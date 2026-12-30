import { defineConfig, mergeConfig } from "vite";
import base from "./vite.config";
if (!process.env.PILOT_TMPDIR) throw new Error("The security pilot must supply its private environment directory");
export default mergeConfig(base, defineConfig({ envDir: process.env.PILOT_TMPDIR }));
