export default function ComingSoon({ name }: { name: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-zinc-500">
      <span className="text-4xl">🚧</span>
      <p className="text-sm">{name} は今後のフェーズで実装予定です</p>
    </div>
  );
}
