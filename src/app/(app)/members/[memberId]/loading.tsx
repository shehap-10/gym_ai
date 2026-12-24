import { PageSkeleton } from "@/components/ui/Skeleton";

export default function MemberProfileLoading() {
  return <PageSkeleton cards={3} rows={5} />;
}
