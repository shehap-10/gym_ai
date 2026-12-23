import { PageSkeleton } from "@/components/ui/Skeleton";

export default function BookingsLoading() {
  return <PageSkeleton cards={4} rows={6} />;
}
