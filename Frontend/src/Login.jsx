import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { AnimatePresence, motion } from "motion/react";
import { Eye, EyeOff, LoaderCircle, TriangleAlert, CheckCircle2 } from "lucide-react";
import { API_URL } from "@/api";
import { ENTRANCE_UP, SPRING_BOUNCY, SPRING_PANEL, STAGGER_FAST } from "@/lib/motion";
import { BrandMark } from "@/components/BrandMark";
import { DoodlePad } from "@/components/DoodlePad";
import { Guesser } from "@/components/Guesser";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

function Login() {
  const [data, setData] = useState({
    username: "",
    email: "",
    password: "",
  });
  const [isRegister, setIsRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [isDoodling, setIsDoodling] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  function handleChange(event) {
    const { name, value } = event.target;
    setData((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  }

  function switchMode(nextRegister) {
    if (nextRegister === isRegister) return;
    setIsRegister(nextRegister);
    setError("");
    setSuccess("");
    setShowPassword(false);
  }

  async function handleLogin(event) {
    event?.preventDefault();
    setError("");
    setSuccess("");

    if (!data.email.trim() || !data.password.trim()) {
      setError("Enter both your username or email and your password.");
      return;
    }
    if (data.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    try {
      setLoading(true);
      const resp = await axios.post(
        `${API_URL}/api/auth/login`,
        {
          identifier: data.email.trim(),
          password: data.password,
        },
        { withCredentials: true }
      );
      localStorage.setItem("token", resp.data.token);
      navigate("/lobby");
    } catch (err) {
      const backendMessage = err.response?.data?.message;
      setError(backendMessage || "Could not log in. Check your details and try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(event) {
    event?.preventDefault();
    setError("");
    setSuccess("");

    if (!data.username.trim()) {
      setError("Choose a username to create your account.");
      return;
    }
    if (!data.email.trim()) {
      setError("Enter an email address for your account.");
      return;
    }
    if (!data.password.trim()) {
      setError("Enter a password with at least 6 characters.");
      return;
    }
    if (data.password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    try {
      setLoading(true);
      const resp = await axios.post(
        `${API_URL}/api/auth/register`,
        {
          username: data.username.trim(),
          email: data.email.trim(),
          password: data.password,
        },
        { withCredentials: true }
      );
      if (resp.status === 201) {
        setIsRegister(false);
        setShowPassword(false);
        setSuccess("Account created. Log in to join a room.");
      }
    } catch (err) {
      const backendMessage = err.response?.data?.message;
      setError(backendMessage || "Could not create your account. Try again.");
    } finally {
      setLoading(false);
    }
  }

  const guesserState = passwordFocused && !showPassword
    ? "shy"
    : error
      ? "unavailable"
      : success
        ? "excited"
        : isDoodling || isTyping
          ? "watching"
          : "idle";

  const lookAt = isDoodling
    ? { x: -1, y: 0.25 }
    : isTyping
      ? { x: 0, y: 0.9 }
      : { x: 0, y: 0 };

  return (
    <main className="sky-tabletop flex min-h-[100dvh] w-full flex-col px-4 py-2.5 sm:px-6 md:px-8 md:py-4">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between pb-1.5 md:pb-2">
        <BrandMark />
        <ThemeToggle />
      </header>

      <motion.div
        variants={STAGGER_FAST}
        initial="hidden"
        animate="show"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-5 md:grid md:grid-cols-12 md:items-center md:gap-8"
      >
        {/* Desktop Interactive Local Doodle Sheet */}
        <motion.section
          variants={ENTRANCE_UP}
          aria-label="Local scratch pad"
          className="hidden md:flex md:col-span-7 flex-col"
        >
          <DoodlePad onActivityChange={setIsDoodling} />
        </motion.section>

        {/* Auth Card Column with Peeking Pencil Mascot */}
        <motion.section
          variants={ENTRANCE_UP}
          aria-label={isRegister ? "Create account form" : "Log in form"}
          className="flex w-full max-w-[430px] flex-col items-center justify-center md:col-span-5 md:max-w-none"
        >
          {/* Peeking Guesser sits directly behind/above card edge */}
          <div className="relative z-10 -mb-[30px] flex flex-col items-center">
            <Guesser
              state={guesserState}
              lookAt={lookAt}
              tiltHint={isRegister ? 3 : -2}
              hideBubble={guesserState !== "excited"}
              message={success ? "You’re in! Log in below." : ""}
            />
          </div>

          <div className="relative z-20 w-full rounded-[14px] border-[3px] border-frame bg-paper p-5 pt-6 shadow-toy-lg sm:px-6 sm:pb-6 sm:pt-7">
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-ink">
              {isRegister ? "Create account" : "Log in"}
            </h1>

            {/* Segmented Login / Register switcher with shared layout pill */}
            <div
              role="tablist"
              aria-label="Account mode"
              className="mt-4 grid grid-cols-2 gap-1.5 rounded-[12px] border-[3px] border-frame bg-paper-edge p-1"
            >
              {[
                { label: "Log in", value: false },
                { label: "Create account", value: true },
              ].map((tab) => {
                const active = isRegister === tab.value;
                return (
                  <button
                    key={tab.label}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchMode(tab.value)}
                    className={cn(
                      "relative min-h-[44px] cursor-pointer rounded-[8px] px-2 font-display text-sm font-bold transition-colors",
                      active ? "text-on-ocean" : "text-ink hover:text-ocean-ink"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="auth-mode-pill"
                        transition={SPRING_BOUNCY}
                        className="absolute inset-0 rounded-[8px] border-2 border-frame bg-ocean"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Reserved minimum height eliminates layout jumps between Log in and Create account */}
            <form
              onSubmit={isRegister ? handleRegister : handleLogin}
              noValidate
              className="mt-4 flex min-h-[346px] flex-col"
            >
              <div className="flex flex-1 flex-col gap-3">
                <AnimatePresence initial={false} mode="popLayout">
                  {isRegister && (
                    <motion.div
                      key="username-field"
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={SPRING_PANEL}
                      className="flex flex-col gap-1.5"
                    >
                      <Label htmlFor="auth-username">Username</Label>
                      <Input
                        id="auth-username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        value={data.username}
                        onChange={handleChange}
                        onFocus={() => setIsTyping(true)}
                        onBlur={() => setIsTyping(false)}
                        placeholder="sketchfox"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-email">
                    {isRegister ? "Email" : "Username or email"}
                  </Label>
                  <Input
                    id="auth-email"
                    name="email"
                    type={isRegister ? "email" : "text"}
                    autoComplete={isRegister ? "email" : "username"}
                    value={data.email}
                    onChange={handleChange}
                    onFocus={() => setIsTyping(true)}
                    onBlur={() => setIsTyping(false)}
                    placeholder={isRegister ? "you@example.com" : "sketchfox or email"}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="auth-password">Password</Label>
                  <div className="relative flex items-center">
                    <Input
                      id="auth-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={isRegister ? "new-password" : "current-password"}
                      value={data.password}
                      onChange={handleChange}
                      onFocus={() => setPasswordFocused(true)}
                      onBlur={() => setPasswordFocused(false)}
                      placeholder="At least 6 characters"
                      className="pr-14"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-1.5 inline-flex h-[40px] w-[44px] cursor-pointer items-center justify-center rounded-[8px] border-2 border-transparent text-ink hover:border-frame hover:bg-sun-wash"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" strokeWidth={2.5} />
                      ) : (
                        <Eye className="h-5 w-5" strokeWidth={2.5} />
                      )}
                    </button>
                  </div>
                </div>

                {/* Inline feedback slot with reserved min-height */}
                <div className="min-h-[44px] pt-0.5">
                  <AnimatePresence mode="wait">
                    {error && (
                      <motion.p
                        key="auth-error"
                        role="alert"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="flex items-start gap-2 rounded-[10px] border-[2.5px] border-frame bg-tomato-wash px-3 py-2 text-sm font-bold leading-snug text-tomato-ink"
                      >
                        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.75} />
                        <span>{error}</span>
                      </motion.p>
                    )}
                    {!error && success && (
                      <motion.p
                        key="auth-success"
                        role="status"
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="flex items-start gap-2 rounded-[10px] border-[2.5px] border-frame bg-leaf-wash px-3 py-2 text-sm font-bold leading-snug text-leaf-ink"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.75} />
                        <span>{success}</span>
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <Button
                type="submit"
                variant="sun"
                size="lg"
                disabled={loading}
                className="mt-2 w-full"
              >
                {loading && <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={2.75} />}
                <span>
                  {loading
                    ? isRegister
                      ? "Creating account…"
                      : "Logging in…"
                    : isRegister
                      ? "Create account"
                      : "Log in"}
                </span>
              </Button>
            </form>
          </div>
        </motion.section>
      </motion.div>
    </main>
  );
}

export default Login;
