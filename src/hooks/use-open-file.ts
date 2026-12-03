import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { getFileUrl } from "@/lib/crm/files.functions";

/** Returns fetchers for private files; never use storage download/authenticated URLs in the client. */
export function useFileUrl() {
  const fn = useServerFn(getFileUrl);
  const getUrl = async (storagePath: string) => (await fn({ data: { storagePath } })).url;
  const open = async (storagePath: string) => {
    try {
      window.open(await getUrl(storagePath), "_blank", "noopener");
    } catch {
      toast.error("Could not open file");
    }
  };
  return { getUrl, open };
}
