export function Brand({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-foreground ${className}`}>
      <img src="/icon-192.png" alt="" className="size-8 rounded-lg" />
      InvFlow
    </span>
  );
}
