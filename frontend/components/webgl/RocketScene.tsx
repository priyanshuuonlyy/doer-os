export function RocketScene() {
  return (
    <div className="pointer-events-none absolute inset-0 -z-0 opacity-60 blur-[10px]">
      <div className="absolute right-[10%] top-[8%] h-28 w-28 rounded-full bg-cyan/20" />
      <div className="absolute left-[25%] top-[30%] h-48 w-48 rounded-full bg-teal/10" />
      <div className="absolute bottom-[12%] right-[30%] h-40 w-40 rounded-full bg-ember/10" />
    </div>
  );
}
