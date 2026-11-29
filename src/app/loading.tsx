export default function GlobalLoading() {
  return (
    <div className="fixed top-0 left-0 right-0 z-[100] h-1 bg-transparent overflow-hidden pointer-events-none">
      <div className="h-full w-1/2 bg-gradient-to-r from-[#D4AF37] via-amber-300 to-[#D4AF37] animate-pulse" />
    </div>
  );
}
