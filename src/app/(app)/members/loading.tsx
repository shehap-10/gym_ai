import { PageSkeleton } from "@/components/ui/Skeleton";

export default function MembersLoading() {
  return <PageSkeleton cards={4} rows={6} />;
}
