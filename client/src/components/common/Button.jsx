import { cn } from "../../lib/utils";

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}) {
  const base =
    "inline-flex items-center justify-center rounded-lg font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";
  const variants = {
    primary:
      "bg-[#ffa41c] text-[#0f172a] hover:bg-[#f89912] focus:ring-[#ffa41c] shadow-sm",
    outline:
      "border border-[#e2e8f0] bg-[#ffffff] text-[#0f172a] hover:bg-[#f1f3f5] focus:ring-[#ffa41c]",
    ghost:
      "bg-transparent text-[#475569] hover:bg-[#f1f3f5] focus:ring-[#ffa41c]",
    secondary:
      "bg-[#0f172a] text-[#ffffff] hover:bg-[#1e293b] focus:ring-[#0f172a]",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-5 py-2.5 text-sm",
    lg: "px-7 py-3 text-base",
  };

  return (
    <button
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    />
  );
}

export default Button;
