import { assertAgentWrite, type AgentEditScope } from "./edit-scope";
import { z } from "zod";
import { parseDocument, type DesignDocument } from "./document";
import { transactionSchema, transact } from "./commands";
export type Transaction = z.infer<typeof transactionSchema>;
export interface GenerationContext extends AgentEditScope {
  prompt: string;
  document: DesignDocument;
  selection: string | null;
}
export function validateProposal(
  context: GenerationContext,
  input: unknown,
): Transaction {
  return validateProposalSnapshot(context, input).transaction;
}

export function validateProposalSnapshot(
  context: GenerationContext,
  input: unknown,
) {
  const proposal = transactionSchema.parse(input);
  const before = parseDocument(context.document);
  const after = transact(before, proposal);
  assertAgentWrite(context, before, after);
  return { transaction: proposal, document: after };
}
