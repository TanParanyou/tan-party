"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/Button";
import { ErrorText } from "@/components/ui/Feedback";
import { Input } from "@/components/ui/Field";
import { api, ApiError, useAction } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export default function LoginPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [isSignUp, setIsSignUp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = useAction(async (form: FormData) => {
    try {
      await api("POST", `/auth/${isSignUp ? "sign-up" : "sign-in"}/email`, Object.fromEntries(form));
    } catch (error) {
      // Better Auth answers in its own English-only format
      if (!(error instanceof ApiError)) throw error;
      const detail =
        error.status === 429
          ? t.login.tooMany
          : error.status === 422
            ? t.login.exists
            : error.status < 500
              ? t.login.invalid
              : "";
      throw new ApiError(error.status, error.code, detail);
    }
    router.replace("/dashboard");
  });

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-12">
        <h1 className="text-2xl font-semibold">{isSignUp ? t.login.signUp : t.login.signIn}</h1>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit.mutate(new FormData(event.currentTarget));
          }}
          className="flex flex-col gap-4"
        >
          {isSignUp ? <Input label={t.login.name} name="name" autoComplete="name" required maxLength={80} /> : null}
          <Input
            label={t.login.email}
            name="email"
            type="email"
            autoComplete="email"
            placeholder={t.login.emailPlaceholder}
            required
          />
          <div className="relative">
            <Input
              label={isSignUp ? t.login.password : t.login.passwordLogin}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete={isSignUp ? "new-password" : "current-password"}
              minLength={isSignUp ? 8 : undefined}
              required
              className="pr-11"
            />
            <button
              type="button"
              aria-label={showPassword ? t.login.hidePassword : t.login.showPassword}
              onClick={() => setShowPassword((shown) => !shown)}
              className="absolute right-0 bottom-0 flex h-(--field) w-11 items-center justify-center rounded-r-full text-ink-muted hover:text-carbon"
            >
              {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
          <ErrorText error={submit.error} />
          <Button type="submit" variant="primary" className="min-h-11" isLoading={submit.isPending}>
            {isSignUp ? t.login.signUp : t.login.signIn}
          </Button>
        </form>
        <Button
          variant="quiet"
          className="self-center"
          onClick={() => {
            submit.reset();
            setIsSignUp(!isSignUp);
          }}
        >
          {isSignUp ? t.login.toSignIn : t.login.toSignUp}
        </Button>
      </main>
    </>
  );
}
