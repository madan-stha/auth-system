import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { CheckCircle, Circle } from "@phosphor-icons/react";
import { useAuth } from "../context/auth-context";
import { getErrorMessage, getErrorStatus } from "../api/errors";
import {
  PASSWORD_RULES,
  registerSchema,
  type RegisterValues,
} from "../lib/schemas";
import AuthLayout from "../components/AuthLayout";
import PasswordField from "../components/PasswordField";

function PasswordChecklist({ password }: { password: string }) {
  return (
    <Box
      component="ul"
      aria-label="Password requirements"
      sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 0.5 }}
    >
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(password);
        return (
          <Stack
            component="li"
            key={rule.label}
            direction="row"
            spacing={1}
            alignItems="center"
            sx={{
              color: met ? "success.main" : "text.secondary",
              transition: "color 300ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          >
            {met ? (
              <CheckCircle size={16} weight="fill" aria-hidden />
            ) : (
              <Circle size={16} aria-hidden />
            )}
            <Typography variant="caption">
              {rule.label}
              <Box component="span" sx={visuallyHidden}>
                {met ? " (met)" : " (not met yet)"}
              </Box>
            </Typography>
          </Stack>
        );
      })}
    </Box>
  );
}

const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
} as const;

export default function Register() {
  const { register: createAccount } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });
  const password = useWatch({ control, name: "password" });

  const onSubmit = async ({ name, email, password }: RegisterValues) => {
    setServerError(null);
    try {
      await createAccount(email, password, name);
      navigate("/login", { state: { registeredEmail: email } });
    } catch (err) {
      if (getErrorStatus(err) === 409) {
        setError("email", {
          message: "An account with this email already exists. Log in instead.",
        });
      } else {
        setServerError(
          getErrorMessage(err, "We couldn't create your account. Please try again.")
        );
      }
    }
  };

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Sign up with your email. You can manage your sessions afterwards."
      footer={
        <>
          Already have an account?{" "}
          <Link component={RouterLink} to="/login">
            Log in
          </Link>
        </>
      }
    >
      <Stack
        component="form"
        noValidate
        spacing={2}
        onSubmit={handleSubmit(onSubmit)}
      >
        <TextField
          label="Name (optional)"
          autoComplete="name"
          autoFocus
          error={!!errors.name}
          helperText={errors.name?.message}
          {...register("name")}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={!!errors.email}
          helperText={errors.email?.message}
          {...register("email")}
        />
        <Stack spacing={1}>
          <PasswordField
            label="Password"
            autoComplete="new-password"
            error={!!errors.password}
            helperText={errors.password?.message}
            {...register("password")}
          />
          <PasswordChecklist password={password} />
        </Stack>
        <PasswordField
          label="Repeat password"
          autoComplete="new-password"
          error={!!errors.confirmPassword}
          helperText={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        {serverError && (
          <Alert severity="error" role="alert">
            {serverError}
          </Alert>
        )}

        <Button type="submit" variant="contained" disabled={isSubmitting}>
          {isSubmitting ? "Creating account" : "Create account"}
        </Button>
      </Stack>
    </AuthLayout>
  );
}
