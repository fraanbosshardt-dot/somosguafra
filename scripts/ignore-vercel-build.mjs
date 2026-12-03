import { deploymentDecision } from "./deployment-policy.mjs";

const decision = deploymentDecision(process.env);
console.log(decision.reason);
// Vercel usa esta convención: 0 omite el build; 1 permite continuarlo.
process.exitCode = decision.allowed ? 1 : 0;
