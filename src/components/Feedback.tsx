export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-20 px-6 animate-fade-in">
      <div className="w-14 h-14 rounded-2xl bg-base-800 flex items-center justify-center text-2xl mb-4">✧</div>
      <h3 className="font-medium text-slate-200">{title}</h3>
      {description && <p className="text-sm text-slate-500 mt-1.5 max-w-sm">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="bg-base-900 border border-base-800 rounded-xl overflow-hidden">
      <div className="aspect-[2/3] skeleton animate-shimmer" />
      <div className="p-3 space-y-2">
        <div className="h-3.5 w-3/4 rounded skeleton animate-shimmer" />
        <div className="h-3 w-1/2 rounded skeleton animate-shimmer" />
      </div>
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-lg px-4 py-3 animate-fade-in">
      {message}
    </div>
  );
}
