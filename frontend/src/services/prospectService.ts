import { Prospect, ProspectCreate, request } from "../api/client";

export const prospectService = {
  list: (search?: string, signal?: AbortSignal) =>
    request<Prospect[]>(
      `/api/prospects${search ? `?search=${encodeURIComponent(search)}` : ""}`,
      { signal }
    ),
  get: (id: string) => request<Prospect>(`/api/prospects/${id}`),
  create: (payload: ProspectCreate) =>
    request<Prospect>("/api/prospects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: Partial<ProspectCreate>) =>
    request<Prospect>(`/api/prospects/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  remove: (id: string) =>
    request<void>(`/api/prospects/${id}`, { method: "DELETE" }),
};
