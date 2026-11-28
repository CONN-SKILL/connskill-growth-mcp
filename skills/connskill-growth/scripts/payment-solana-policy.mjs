// Devnet-only buyer policy. Constants are checked against the server registry.
import crypto from 'node:crypto';
export const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
export const SOLANA_USDC = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';
export const TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const COMPUTE_PROGRAM = 'ComputeBudget111111111111111111111111111111';
export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const sha = value => crypto.createHash('sha256').update(value).digest('hex');
export function base58Bytes(value, size = 32) {
  if (typeof value !== 'string' || !value || value.length > (size === 32 ? 44 : 88)) throw Error('svm_encoding_invalid');
  let n = 0n; for (const c of value) { const d = ALPHABET.indexOf(c); if (d < 0) throw Error('svm_encoding_invalid'); n = n * 58n + BigInt(d); }
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  const bytes = Buffer.concat([Buffer.alloc(value.match(/^1*/)[0].length), n ? Buffer.from(hex, 'hex') : Buffer.alloc(0)]);
  if (bytes.length !== size) throw Error('svm_encoding_invalid'); return bytes;
}
export function isAddress(value) { try { return base58Bytes(value).length === 32; } catch { return false; } }
export function isSignature(value) { try { return base58Bytes(value, 64).length === 64; } catch { return false; } }
export function devnetIdentity(network, asset) { return network === SOLANA_DEVNET && asset === SOLANA_USDC; }
export function purchaseIdForMessage(messageHash) {
  if (!/^[a-f0-9]{64}$/.test(messageHash || '')) throw Error('svm_message_identity_invalid');
  return 'pur_' + sha(`svm-msg-sha256:${SOLANA_DEVNET}:${SOLANA_USDC}:${messageHash}`);
}

// Same pinned noble torsion bytes as the independently reviewed N5 verifier.
const SMALL_ORDER_POINTS = new Set([
  '0100000000000000000000000000000000000000000000000000000000000000',
  'c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a',
  '0000000000000000000000000000000000000000000000000000000000000080',
  '26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05',
  'ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f',
  '26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc85',
  '0000000000000000000000000000000000000000000000000000000000000000',
  'c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac03fa',
]);
export function verifyBuyerSignature(address, message, signature) {
  try {
    const pub = base58Bytes(address), sig = Buffer.from(signature);
    if (sig.length !== 64) return false;
    const le = bytes => BigInt('0x' + Buffer.from(bytes).reverse().toString('hex'));
    for (const point of [pub, sig.subarray(0, 32)]) {
      const encoded=le(point), y=encoded & ((1n << 255n)-1n), p=(1n<<255n)-19n;
      if (y>=p || ((encoded>>255n)===1n && (y===1n || y===p-1n)) || SMALL_ORDER_POINTS.has(point.toString('hex'))) return false;
    }
    if (le(sig.subarray(32)) >= (1n << 252n) + 27742317777372353535851937790883648493n) return false;
    return crypto.verify(null, Buffer.from(message), crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), pub]), format: 'der', type: 'spki' }), sig);
  } catch { return false; }
}
