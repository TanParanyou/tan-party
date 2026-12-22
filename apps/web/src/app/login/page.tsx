"use client";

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
        <h2 className="text-3xl font-bold">{isSignUp ? t.login.signUp : t.login.signIn}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit.mutate(new FormData(event.currentTarget));
          }}
          className="flex flex-col gap-4"
        >
          {isSignUp ? <Input label={t.login.name} name="name" autoComplete="name" required maxLength={80} /> : null}
          <Input label={t.login.email} name="email" type="email" autoComplete="email" required />
          <Input
            label={t.login.password}
            name="password"
            type="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            minLength={8}
            required
          />
          <ErrorText error={submit.error} />
          <Button type="submit" variant="accent" isLoading={submit.isPending} className="min-h-12">
            {isSignUp ? t.login.signUp : t.login.signIn}
          </Button>
        </form>
        <Button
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
