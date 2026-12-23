import { PageSkeleton } from "@/components/ui/Skeleton";

export default function MembershipsLoading() {
  return <PageSkeleton cards={4} rows={6} />;
}
