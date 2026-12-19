import { GetParameterCommand, type SSMClient } from '@aws-sdk/client-ssm';

/** The same names are in infra/modules/api/functions.tf. */
export const PARAMETER = {
  ORIGIN_SECRET: '/paystub-checker/origin-secret',
  KEY_HASHES: '/paystub-checker/tester-key-hashes',
} as const;
export type ParameterName = (typeof PARAMETER)[keyof typeof PARAMETER];

export type ReadParameter = (name: ParameterName) => Promise<string>;

/** Reads on every call, so a changed secret or a revoked key is never served from an old copy. */
export const createParameterReader = (ssmClient: SSMClient): ReadParameter => async (name) => {
  const { Parameter: parameter } = await ssmClient.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
  if (!parameter?.Value) throw new Error('The parameter is empty.');
  return parameter.Value;
};
