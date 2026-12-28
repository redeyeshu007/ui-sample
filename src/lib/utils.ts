import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** Paths inside the JSON are relative to the demo folder. This is the one place that makes them addresses. */
export const asset = (path: string) => `${import.meta.env.BASE_URL}demo/${path}`;
