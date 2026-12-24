import Image from "next/image";

/** The Earnet logo tile (rider + wordmark on black), as the user designed it. */
export function Logo({ size = 64, className = "", priority }: { size?: number; className?: string; priority?: boolean }) {
  return (
    <Image
      src="/brand/logo-320.png"
      alt="Earnet"
      width={size}
      height={size}
      priority={priority}
      className={`rounded-[22%] ${className}`}
    />
  );
}
