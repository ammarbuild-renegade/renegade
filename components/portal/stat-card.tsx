type StatCardProps = {
  title: string
  count: number
  description: string
}

export function StatCard({ title, count, description }: StatCardProps) {
  return (
    <div className="bg-card rounded-xl border p-5 transition-shadow hover:shadow-md">
      <p className="text-muted-foreground text-sm font-medium">{title}</p>

      <p className="mt-3 text-3xl font-semibold tracking-tight">
        {count.toString().padStart(2, '0')}
      </p>

      <p className="text-muted-foreground mt-2 text-xs">{description}</p>
    </div>
  )
}
