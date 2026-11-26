import path from "node:path";
/** Single persistent data directory (accounts, lectures, jobs, checkpoints). Override with SMLE_DATA_DIR. */
export const DATA_DIR = process.env.SMLE_DATA_DIR ? path.resolve(process.env.SMLE_DATA_DIR) : path.join(process.cwd(), ".data");
