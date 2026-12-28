import { createClient } from "@supabase/supabase-js";
// These are public client configuration values, not privileged API credentials.
// Environment variables can override them for development or a different project.
const url=import.meta.env.VITE_SUPABASE_URL || "https://yntzeenfmrtvfzjwazwz.supabase.co";
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_U8XZ4035nPpBtk91gr89RQ_3U4htPwE";
export const supabase=typeof url==="string"&&url.startsWith("https://")&&typeof key==="string"&&key.length>10
  ?createClient(url,key):null;
