import { bffEndpoints } from "@/config/api-endpoints";
import { requestAction } from "@/lib/api/browser";

/**
 * The browser's view of file uploads.
 *
 * Every call goes to our own Route Handler, so the `httpOnly` token never
 * reaches JavaScript. Network failures are flattened to `ActionResult`.
 */

export const filesApi = {
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);

    return requestAction<{ filePath: string }>(bffEndpoints.files.upload, {
      method: "POST",
      body: form,
    });
  },

  remove: (filename: string) =>
    requestAction<null>(bffEndpoints.files.remove, {
      method: "POST",
      body: JSON.stringify({ filename }),
    }),
};
