import Link from "next/link";
import { ROUTES } from "@/constants/routes";

interface PublicMenuErrorProps {
  message: string;
  /** Given when trying again can help. */
  onRetry?: () => void;
}

export function PublicMenuError({ message, onRetry }: PublicMenuErrorProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 px-5 py-10 text-center">
      <div className="max-w-lg space-y-3">
        <h1 className="font-[family-name:var(--font-serif-display)] text-2xl font-bold text-[#14110e]">
          Menu unavailable
        </h1>
        <p className="text-sm leading-relaxed text-[#6b6458]">{message}</p>
      </div>

      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="h-12 rounded-full bg-[#14110e] px-7 text-base font-semibold text-white outline-none focus-visible:ring-3 focus-visible:ring-[#14110e]/40"
        >
          Try again
        </button>
      ) : null}

      <Link
        href={ROUTES.home}
        className="text-sm font-medium text-[#14110e] underline-offset-4 hover:underline"
      >
        Back to My Menu
      </Link>
    </div>
  );
}
