import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/** The key the widget and the Shortcuts carry in their address (it opens only their feeds). */
export function useAccessKey(): string {
  const q = useQuery({ queryKey: ["access-key"], queryFn: api.accessKey, staleTime: Infinity });
  return q.data?.key ?? "";
}

export const withKey = (url: string, key: string) => (key ? `${url}?key=${key}` : url);
