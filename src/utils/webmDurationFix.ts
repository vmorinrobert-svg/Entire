/**
 * Patches missing or zero EBML Duration metadata into browser-recorded WebM blobs
 * so mobile uploaders, Facebook, YouTube, and TikTok recognize the full video length.
 * Safely returns the original blob untouched if the input is not a standard WebM stream.
 */

function readVint(bytes: Uint8Array, offset: number): { length: number; value: number } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let mask = 0x80;
  let length = 1;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 8 || offset + length > bytes.length) return null;

  let value = first & ~mask;
  for (let i = 1; i < length; i++) {
    value = value * 256 + bytes[offset + i];
  }
  return { length, value };
}

function readId(bytes: Uint8Array, offset: number): { length: number; id: number } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;

  let mask = 0x80;
  let length = 1;
  while (length <= 4 && (first & mask) === 0) {
    mask >>= 1;
    length += 1;
  }
  if (length > 4 || offset + length > bytes.length) return null;

  let id = 0;
  for (let i = 0; i < length; i++) {
    id = id * 256 + bytes[offset + i];
  }
  return { length, id };
}

function encodeVintWithLength(value: number, length: number): Uint8Array {
  const out = new Uint8Array(length);
  let remaining = value;
  for (let i = length - 1; i >= 0; i--) {
    out[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  out[0] |= 1 << (8 - length);
  return out;
}

export async function fixWebmDuration(blob: Blob, durationMs: number): Promise<Blob> {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return blob;
  if (!blob.type.toLowerCase().includes('webm')) return blob;

  try {
    const headerSliceSize = Math.min(blob.size, 128 * 1024);
    const headerBuf = new Uint8Array(await blob.slice(0, headerSliceSize).arrayBuffer());

    // Verify EBML header (0x1A45DFA3)
    if (
      headerBuf.length < 16 ||
      headerBuf[0] !== 0x1a ||
      headerBuf[1] !== 0x45 ||
      headerBuf[2] !== 0xdf ||
      headerBuf[3] !== 0xa3
    ) {
      return blob;
    }

    let pos = 4;
    const ebmlSize = readVint(headerBuf, pos);
    if (!ebmlSize) return blob;
    pos += ebmlSize.length + ebmlSize.value;

    // Locate Segment (0x18538067)
    if (
      pos + 4 >= headerBuf.length ||
      headerBuf[pos] !== 0x18 ||
      headerBuf[pos + 1] !== 0x53 ||
      headerBuf[pos + 2] !== 0x80 ||
      headerBuf[pos + 3] !== 0x67
    ) {
      return blob;
    }
    const segSizeOffset = pos + 4;
    const segSize = readVint(headerBuf, segSizeOffset);
    if (!segSize) return blob;

    // Check if Segment size is unknown (all data bits 1)
    const maxSegData = Math.pow(2, 7 * segSize.length) - 1;
    const segHasKnownSize = segSize.value !== maxSegData;
    let cursor = segSizeOffset + segSize.length;

    // Scan top-level Segment children for Info (0x1549A966)
    const scanLimit = Math.min(headerBuf.length - 8, 64 * 1024);
    let infoIdOffset = -1;
    let infoSizeOffset = -1;
    let infoSizeInfo: { length: number; value: number } | null = null;

    while (cursor < scanLimit) {
      const elemId = readId(headerBuf, cursor);
      if (!elemId) break;
      const elemSize = readVint(headerBuf, cursor + elemId.length);
      if (!elemSize) break;

      if (elemId.id === 0x1549a966) {
        infoIdOffset = cursor;
        infoSizeOffset = cursor + elemId.length;
        infoSizeInfo = elemSize;
        break;
      }

      const nextPos = cursor + elemId.length + elemSize.length + elemSize.value;
      if (nextPos <= cursor) break;
      cursor = nextPos;
    }

    if (infoIdOffset < 0 || !infoSizeInfo) return blob;

    const infoBodyStart = infoSizeOffset + infoSizeInfo.length;
    const infoBodyEnd = Math.min(headerBuf.length, infoBodyStart + infoSizeInfo.value);

    let timecodeScale = 1_000_000;
    let durationDataOffset = -1;
    let durationByteLen = 0;

    let inner = infoBodyStart;
    while (inner < infoBodyEnd) {
      const childId = readId(headerBuf, inner);
      if (!childId) break;
      const childSize = readVint(headerBuf, inner + childId.length);
      if (!childSize) break;
      const dataStart = inner + childId.length + childSize.length;

      if (childId.id === 0x2ad7b1 && dataStart + childSize.value <= infoBodyEnd) {
        let scale = 0;
        for (let i = 0; i < childSize.value; i++) {
          scale = scale * 256 + headerBuf[dataStart + i];
        }
        if (scale > 0) timecodeScale = scale;
      } else if (childId.id === 0x4489 && dataStart + childSize.value <= infoBodyEnd) {
        durationDataOffset = dataStart;
        durationByteLen = childSize.value;
      }

      inner = dataStart + childSize.value;
    }

    const scaledDuration = (durationMs * 1_000_000) / timecodeScale;

    if (durationDataOffset >= 0 && (durationByteLen === 8 || durationByteLen === 4)) {
      const patchedHeader = headerBuf.slice();
      const view = new DataView(patchedHeader.buffer);
      if (durationByteLen === 8) {
        view.setFloat64(durationDataOffset, scaledDuration, false);
      } else {
        view.setFloat32(durationDataOffset, scaledDuration, false);
      }
      return new Blob([patchedHeader, blob.slice(headerSliceSize)], { type: blob.type });
    }

    // Insert Duration element (ID 0x4489, size 0x88 = 8 bytes, float64) right at start of Info body
    // Only safe if we use a fixed 8-byte VINT length for Info if needed, or if Info size fits its existing VINT length
    const durationElem = new Uint8Array(11);
    durationElem[0] = 0x44;
    durationElem[1] = 0x89;
    durationElem[2] = 0x88;
    new DataView(durationElem.buffer).setFloat64(3, scaledDuration, false);

    const newInfoVal = infoSizeInfo.value + durationElem.length;
    const maxForVint = Math.pow(2, 7 * infoSizeInfo.length) - 2;
    if (newInfoVal > maxForVint) {
      return blob;
    }

    const prefix = headerBuf.slice(0, infoBodyStart);
    const updatedInfoSize = encodeVintWithLength(newInfoVal, infoSizeInfo.length);
    prefix.set(updatedInfoSize, infoSizeOffset);

    if (segHasKnownSize) {
      const newSegVal = segSize.value + durationElem.length;
      const maxSegFit = Math.pow(2, 7 * segSize.length) - 2;
      if (newSegVal <= maxSegFit) {
        prefix.set(encodeVintWithLength(newSegVal, segSize.length), segSizeOffset);
      }
    }

    const middle = headerBuf.slice(infoBodyStart);
    return new Blob([prefix, durationElem, middle, blob.slice(headerSliceSize)], {
      type: blob.type,
    });
  } catch {
    return blob;
  }
}
