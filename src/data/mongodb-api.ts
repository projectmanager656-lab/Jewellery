import type { Product } from "../types";

export interface ApiCategory {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
}

export interface AdminProduct extends Omit<Product, "discountPrice"> {
  categoryId: string;
  isPublished: boolean;
  isAvailable: boolean;
  currency: string;
  discountPrice: number | null;
  isSample: boolean;
  stockQuantity: number;
  sizes: string[];
  images: Array<{ id: string; url: string; altText: string; displayOrder: number }>;
}

export interface ProductDraft {
  categoryId: string;
  code: string;
  name: string;
  description: string;
  price: number | null;
  discountPrice: number | null;
  currency: string;
  material: string;
  purity: string;
  weight: string;
  gemstone: string;
  sizes: string[];
  stockQuantity: number;
  isSample: boolean;
  availability: boolean;
  isPublished: boolean;
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestseller: boolean;
}

export const emptyProductDraft: ProductDraft = {
  categoryId: "", code: "", name: "", description: "", price: null,
  discountPrice: null, currency: "INR", material: "", purity: "", weight: "", gemstone: "",
  sizes: [], stockQuantity: 0, isSample: false,
  availability: true, isPublished: false, isFeatured: false,
  isNewArrival: false, isBestseller: false,
};

export class ApiError extends Error {
  status: number;
  details: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 12_000);
  const abortFromCaller = () => controller.abort(init.signal?.reason);
  if (init.signal?.aborted) abortFromCaller();
  else init.signal?.addEventListener("abort", abortFromCaller, { once: true });

  let response: Response;
  let responseText: string;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers,
      credentials: "include",
      signal: controller.signal,
    });
    if (response.status === 204) return undefined as T;
    responseText = await response.text();
  } catch (cause) {
    if (timedOut) {
      throw new ApiError("The backend did not respond in time. Check its MongoDB connection and restart it.", 0);
    }
    if (init.signal?.aborted) throw cause;
    throw new ApiError("Could not reach the backend. Confirm it is running and can connect to MongoDB Atlas.", 0);
  } finally {
    clearTimeout(timeoutId);
    init.signal?.removeEventListener("abort", abortFromCaller);
  }

  let body: unknown = null;
  if (responseText) {
    try {
      body = JSON.parse(responseText) as unknown;
    } catch {
      body = null;
    }
  }
  if (!response.ok) {
    const payload = body && typeof body === "object" ? body as { error?: unknown; details?: unknown } : {};
    const message = typeof payload.error === "string"
      ? payload.error
      : responseText.trim() && responseText.length < 240
        ? responseText.trim()
        : `Request failed (${response.status}).`;
    throw new ApiError(message, response.status, payload.details);
  }
  return body as T;
}

export function uploadFilesWithProgress<T>(path: string, body: FormData, onProgress: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api${path}`);
    xhr.withCredentials = true;
    xhr.timeout = 120_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onerror = () => reject(new ApiError("Upload could not reach the backend. Check that the API is running.", 0));
    xhr.ontimeout = () => reject(new ApiError("The image upload timed out. Try fewer or smaller images.", 0));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try { resolve((xhr.responseText ? JSON.parse(xhr.responseText) : undefined) as T); }
        catch { reject(new ApiError("The server returned an unreadable upload response.", xhr.status)); }
        return;
      }
      let message = `Image upload failed (${xhr.status}).`;
      try {
        const response = JSON.parse(xhr.responseText) as { error?: unknown };
        if (typeof response.error === "string") message = response.error;
      } catch { /* Use the status message if the server body is not JSON. */ }
      reject(new ApiError(message, xhr.status));
    };
    xhr.send(body);
  });
}

export async function readPublishedCatalogue(): Promise<Product[]> {
  const limit = 500;
  const first = await apiRequest<{ items: Product[]; total: number }>(`/products?page=1&limit=${limit}`);
  const products = [...first.items];
  const pageCount = Math.ceil(first.total / limit);
  for (let page = 2; page <= pageCount; page += 1) {
    const response = await apiRequest<{ items: Product[] }>(`/products?page=${page}&limit=${limit}`);
    products.push(...response.items);
  }
  return products;
}

export async function readCategories(): Promise<ApiCategory[]> {
  const response = await apiRequest<{ items: ApiCategory[] }>("/categories");
  return response.items;
}

export function productDraftPayload(draft: ProductDraft) {
  return {
    categoryId: draft.categoryId,
    code: draft.code.trim(),
    name: draft.name.trim(),
    description: draft.description.trim(),
    price: draft.price,
    discountPrice: draft.discountPrice,
    currency: draft.currency,
    material: draft.material.trim(),
    purity: draft.purity.trim(),
    weight: draft.weight.trim(),
    gemstone: draft.gemstone.trim(),
    sizes: draft.sizes,
    stockQuantity: draft.stockQuantity,
    isSample: draft.isSample,
    availability: draft.availability,
    isPublished: draft.isPublished,
    isFeatured: draft.isFeatured,
    isNewArrival: draft.isNewArrival,
    isBestseller: draft.isBestseller,
  };
}
