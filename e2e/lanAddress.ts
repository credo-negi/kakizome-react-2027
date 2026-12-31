import { networkInterfaces } from 'node:os'

/** localhost は HTTP でも制限を受けないため、HTTP の確認には LAN の IP アドレスが要る */
export function lanAddress(): string | undefined {
  return Object.values(networkInterfaces())
    .flat()
    .find((address) => address && address.family === 'IPv4' && !address.internal)?.address
}
