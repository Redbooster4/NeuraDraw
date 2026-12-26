const userModel = require("../models/user.model")
const sessionModel = require("../models/session.model")
const jwt = require("jsonwebtoken")
const bcrypt = require("bcryptjs")

const isProd = process.env.NODE_ENV === "production";

function isHttpsRequest(req) {
    return Boolean(req?.secure || req?.headers?.["x-forwarded-proto"] === "https");
}

function getRefreshCookieOptions(req) {
    const secure = isProd && isHttpsRequest(req);
    return {
        httpOnly: true,
        secure,
        sameSite: secure ? "none" : "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
    };
}

function getClearCookieOptions(req) {
    const secure = isProd && isHttpsRequest(req);
    return {
        httpOnly: true,
        secure,
        sameSite: secure ? "none" : "lax",
    };
}

async function match(refreshToken, sessions) {
    let matchedSession = null;
    for(const session of sessions){
        const isMatch = await bcrypt.compare(refreshToken, session.refreshTokenHash)
        if(isMatch){
            matchedSession = session
            break
        }
    }
    if(!matchedSession){
        return null
    }
    else {
        return matchedSession
    }
}

async function registerUser(req, res) {
    const body = req.body || {};
    const username = typeof body.username === "string" ? body.username.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!username || !email || !password) {
        return res.status(400).json({ message: "Username, email, and password are required" });
    }
    if (password.length < 6) {
        return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    try {
        const userExists = await userModel.findOne({
            $or: [
                {username},
                {email}
            ]
        })
        if(userExists){
            return res.status(409).json({
                "message": "Username or Email Exists"
            })
        }
        const hashedpw = await bcrypt.hash(password, 10)
        await userModel.create({
            username,
            email,
            password: hashedpw
        });
        res.status(201).json({
            message: "Account created successfully. You can now log in."
        })
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: "Username or email already exists" });
        }
        console.error("Register error:", error);
        res.status(500).json({ message: "Internal server error" });
    }
}

async function loginUser(req, res) {
    const { identifier, password } = req.body || {};

    const normalizedIdentifier = typeof identifier === "string" ? identifier.trim() : "";
    const emailLookup = normalizedIdentifier.toLowerCase();
    if (!normalizedIdentifier || typeof password !== "string" || !password) {
        return res.status(400).json({
            "message": "Username/email and password are required"
        })
    }

    const user = await userModel.findOne({ 
        $or: [
            {username: normalizedIdentifier},
            {email: emailLookup}
        ]
     })
    if(!user) {
        return res.status(400).json({
            "message": "Invalid username/email or password"
        })
    }
    const isMatch = await bcrypt.compare(password, user.password)
    if(!isMatch) {
        return res.status(400).json({"message": "Wrong Password"})
    }
    const refreshToken = jwt.sign({
        id: user._id
    }, 
    process.env.JWT_SECRET, 
    {
        expiresIn: "7d"
    })
    const HashedToken = await bcrypt.hash(refreshToken, 10)
    const session = await sessionModel.create({
        user: user._id,
        refreshTokenHash: HashedToken,
        ip: req.ip || "unknown",
        userAgent: req.headers["user-agent"] || "unknown",
    })

    const accessToken = jwt.sign({
        id: user._id,
        username: user.username,
        sessionId: session._id
    }, 
    process.env.JWT_SECRET, 
    {
        expiresIn: "15m"
    })

    res.cookie("refreshToken", refreshToken, getRefreshCookieOptions(req))
    res.status(201).json({
        "message": "Login Successful",
        "user": {
            _id: user._id,
            username: user.username,
            email: user.email,
        },
        "token": accessToken
    })
}

async function getUser(req, res) {
    const token = req.headers.authorization?.split(" ")[ 1 ];
    //const token = req.cookies.token ??
    try{
            if(!token){
                return res.status(401).json({
                    "message": "No Token Present"
                })
            }
            const decoded = jwt.verify(token, process.env.JWT_SECRET)
            const user = await userModel.findById(decoded.id).select("-password");
            if (!user) {
                return res.status(404).json({
                    "message": "User not found"
                })
            }
            return res.status(200).json({
                "message": "User Found !!",
                "user": user
            })
        }
        catch(err) {
            return res.status(401).json({
                "message": "Invalid Token"
            })
        }
}

async function getAccessToken(req, res) {
    const token = req.cookies?.refreshToken

    if(!token) {
        return res.status(401).json({
                    "message": "No Token Present"
                })
    }

    let decode;
    try {
        decode = jwt.verify(token, process.env.JWT_SECRET)
    } catch (err) {
        return res.status(401).json({
            "message": "Invalid or Expired Token"
        })
    }
    const sessions = await sessionModel.find({
        user: decode.id,
        revoked: false,
    })

    const matchedSession = await match(token, sessions)
    if (!matchedSession) {
        return res.status(401).json({
            "message": "Session Not Found !!"
        });
    }
    const existingUser = await userModel.findById(decode.id).select("username").lean();
    const accessToken = jwt.sign({
        id: decode.id,
        username: existingUser?.username || decode.username,
        sessionId: matchedSession._id,
    }, 
    process.env.JWT_SECRET, 
    {
        expiresIn: "15m"
    })
    
    const refreshToken = jwt.sign({
        id: decode.id
    }, 
    process.env.JWT_SECRET, 
    {
        expiresIn: "7d"
    })

    const newRefreshTokenHash = await bcrypt.hash(refreshToken, 10)
    matchedSession.refreshTokenHash = newRefreshTokenHash
    await matchedSession.save()
    res.cookie("refreshToken", refreshToken, getRefreshCookieOptions(req))

    res.status(200).json({
        "message": "Access Token Generated",
        accessToken
    })
}

async function logoutUser(req, res) {
    const refreshToken = req.cookies?.refreshToken;

    if(!refreshToken) {
        return res.status(200).json({
            "message": "Logout Success !!"
        })
    }

    try {
        const decoded = jwt.verify(refreshToken, process.env.JWT_SECRET)
        const sessions = await sessionModel.find({
            user: decoded.id,
            revoked: false,
        })
        const matchedSession = await match(refreshToken, sessions)
        if (matchedSession) {
            matchedSession.revoked = true
            await matchedSession.save()
        }
    } catch (err) {
        // Token is already invalid or expired; still clear the cookie below.
    }

    res.clearCookie("refreshToken", getClearCookieOptions(req))

    return res.status(200).json({
            "message": "Logout Success !!"
        })
}

module.exports = { registerUser, loginUser, getUser, getAccessToken, logoutUser }
