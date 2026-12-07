import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { profileKeys, REF_STALE_TIME } from "@/lib/query-keys";
import { getMyProfile } from "@/services/pessoas";

export function useProfile() {
  const { user } = useAuth();

  return useQuery({
    queryKey: profileKeys.me(),
    queryFn: getMyProfile,
    enabled: !!user,
    refetchOnWindowFocus: false,
    staleTime: REF_STALE_TIME,
  });
}
