import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PixelTrail from './components/PixelTrail';
import axios from 'axios';
import { API_URL } from "./api";

function Login() {
    const [data, setData] = useState({
        username: "",
        email: "",
        password: ""
    })
    const [isRegister, setIsRegister] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    function handleChange(e){
        setData({ ...data, [e.target.name]: e.target.value });
    }
    
    async function handleLogin(e){
        e?.preventDefault();
        setError("");
        setSuccess("");
        if(!data.email.trim() || !data.password.trim()){
            setError("Username/Email and Password are required");
            return;
        }
        if(data.password.length < 6){
            setError("Password must be at least 6 characters");
            return;
        }
        try{
            setLoading(true);
                const resp = await axios.post(
                `${API_URL}/api/auth/login`,
                {
                    identifier: data.email || data.username, 
                    password: data.password
                },
                {
                    withCredentials: true
                });
                localStorage.setItem("token", resp.data.token);
                navigate("/lobby");
            }
        catch(err){
            console.log("Login Error Occured: ", err);
            const backendMessage = err.response?.data?.message;
            setError(backendMessage || "Login Failed");
        }
        finally{
            setLoading(false);
        }
    }

    async function handleRegister(e){
        e?.preventDefault();
        setError("");
        setSuccess("");
        if(!data.username.trim()){
            setError("Username is Required")
            return
        }
        if(!data.email.trim()){
            setError("Email is Required")
            return
        }
        if(!data.password.trim()){
            setError("Password is Required")
            return
        }
        if(data.password.length < 6){
            setError("Password must be at least 6 characters")
            return
        }
        try{
            setLoading(true);
            const resp = await axios.post(
            `${API_URL}/api/auth/register`,
            {
                username: data.username,
                email: data.email, 
                password: data.password
            },
            {
                withCredentials: true
            });
            if(resp.status === 201){
                setIsRegister(false);
                setSuccess("Account created successfully. Please log in.");
            }
        }
        catch(err){
            console.log("Registeration Error Occured: ", err);
            const backendMessage = err.response?.data?.message;
            setError(backendMessage || "Registeration Failed");
        }
        finally {
            setLoading(false);
        } 
    }

    return (
        <div className="flex min-h-screen" style={{ background: "#0E0C1A" }}>
            <div className="hidden md:flex w-1/2 items-center justify-center relative overflow-hidden" style={{ background: "#0c091b" }}>
                <PixelTrail
                    gridSize={50}
                    trailSize={0.1}
                    maxAge={250}
                    interpolate={5}
                    color="#7F77DD"
                    gooeyFilter={{ id: "custom-goo-filter", strength: 2 }}
                    gooeyEnabled
                    gooStrength={2}
                />
                <div className="absolute text-center pointer-events-none">
                    <div className="text-5xl mb-4" style={{ color: "#594bf9" }}>✦</div>
                    <h1 className="text-4xl font-bold mb-2" style={{ color: "#EEEDFE" }}>Welcome Back</h1>
                    <p className="text-sm" style={{ color: "#594bf9" }}>Your canvas is waiting</p>
                </div>
            </div>
            <div className="flex flex-col items-center justify-center flex-1 px-8" style={{ background: "#1a1556" }}>
                <div className="w-full max-w-md">
                    <h1 className="text-3xl font-bold mb-1" style={{ color: "#EEEDFE" }}>
                        {
                            isRegister?"Register":"Login"
                        }
                    </h1>
                    <p className="text-sm mb-8" style={{ color: "#594bf9" }}>
                        {isRegister ? "Create an account with a username, email, and password" : "Enter your credentials to continue"}
                    </p>
                    {isRegister && (
                        <form onSubmit={handleRegister} className="flex flex-col w-full">
                            <input
                                type="text"
                                name="username"
                                placeholder="Username"
                                value={data.username}
                                onChange={handleChange}
                                className="w-full rounded-lg px-4 py-3 mb-4 text-sm focus:outline-none focus:ring-2 focus:ring-white"
                                style={{
                                    background: "#0E0C1A",
                                    border: "1px solid #594bf9",
                                    color: "#EEEDFE",
                                }}
                            />
                            <input
                                type="email"
                                name="email"
                                placeholder="Email"
                                value={data.email}
                                onChange={handleChange}
                                className="w-full rounded-lg px-4 py-3 mb-4 text-sm focus:outline-none focus:ring-2 focus:ring-white"
                                style={{
                                    background: "#0E0C1A",
                                    border: "1px solid #594bf9",
                                    color: "#EEEDFE",
                                }}
                            />
                            <input
                                type="password"
                                name="password"
                                placeholder="Password"
                                value={data.password}
                                onChange={handleChange}
                                className="w-full rounded-lg px-4 py-3 mb-6 text-sm focus:outline-none focus:ring-2 focus:ring-white"
                                style={{
                                    background: "#0E0C1A",
                                    border: "1px solid #594bf9",
                                    color: "#EEEDFE",
                                }}
                            />
                            <button 
                                type="submit"
                                className="items-center font-semibold py-2 rounded-xl transition duration-200 mb-8"
                                style={{ background: "#594bf9", color: "#EEEDFE" }}
                                onMouseEnter={e => e.target.style.background="#776bfc"}
                                onMouseLeave={e => e.target.style.background="#594bf9"}
                                disabled={loading}>
                                {loading?"Creating Account...": "Create Account"}
                            </button>
                        </form>
                    )}
                    {!isRegister && (
                        <form onSubmit={handleLogin} className="flex flex-col gap-5 w-full">
                            <input
                                type="text"
                                name="email"
                                placeholder="Username or Email"
                                value={data.email}
                                onChange={handleChange}
                                className="w-full rounded-lg px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-white"
                                style={{
                                    background: "#0E0C1A",
                                    border: "1px solid #594bf9",
                                    color: "#EEEDFE",
                                }}
                            />
                            <input
                                type="password"
                                name="password"
                                placeholder="Password"
                                value={data.password}
                                onChange={handleChange}
                                className="w-full rounded-lg px-4 py-3 mb-6 text-sm focus:outline-none focus:ring-2 focus:ring-white"
                                style={{
                                    background: "#0E0C1A",
                                    border: "1px solid #594bf9",
                                    color: "#EEEDFE",
                                }}
                            />
                            <button 
                                type="submit"
                                className="items-center w-40 font-semibold py-2 rounded-xl transition duration-200 mb-8"
                                style={{ background: "#594bf9", color: "#EEEDFE" }}
                                onMouseEnter={e => e.target.style.background="#776bfc"}
                                onMouseLeave={e => e.target.style.background="#594bf9"}
                                disabled={loading}>
                                {loading?"Loading...":"Login"}
                            </button>
                        </form>
                    )}
                    
                    <p className="text-center text-sm mt-6" style={{ color: "#594bf9" }}>
                        {
                            isRegister?"Already Have An Account ?":"Don't have an Account ?"
                        }
                        <span 
                            className="cursor-pointer font-medium" 
                            style={{ color: "#ffffff" }} 
                            onClick={() => {
                                setIsRegister(!isRegister);
                                setError("");
                                setSuccess("");
                            }}> 
                                {isRegister?" Log In":" Sign up"}
                        </span>
                    </p>
                    {
                        error&&(
                            <p className="text-red-500 text-sm text-center mt-4 font-medium bg-red-500/10 py-2 rounded-lg border border-red-500/20">
                                {error}
                            </p>
                        )
                    }
                    {
                        success&&(
                            <p className="text-green-300 text-sm text-center mt-4 font-medium">
                                {success}
                            </p>
                        )
                    }
                </div>
            </div>
        </div>
    );
}
export default Login;
