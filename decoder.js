// Decodes the chapter data that manhuagui embeds in each chapter page.
//
// The page contains an inline script of the form
//   window["\x65\x76\x61\x6c"](function(p,a,c,k,e,d){...}('<packed>', 62, 88, '<lz-base64>'['\x73\x70\x6c\x69\x63']('\x7c'), 0, {}))
// where the word list is LZString-compressed (base64) and "splic" decompresses
// and splits it on "|". Unpacking yields:
//   SMH.imgData({...chapter json...}).preInit();
// This file reproduces that without eval (which MV3 extensions cannot use).

(function (root) {
  "use strict";

  const KEY_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";

  // LZString.decompressFromBase64 (MIT, Pieroxy), trimmed to what we need.
  function lzDecompressFromBase64(input) {
    if (input == null || input === "") return "";
    const rev = {};
    for (let i = 0; i < KEY_B64.length; i++) rev[KEY_B64.charAt(i)] = i;
    return lzDecompress(input.length, 32, (i) => rev[input.charAt(i)]);
  }

  function lzDecompress(length, resetValue, getNextValue) {
    const dictionary = [0, 1, 2];
    let enlargeIn = 4, dictSize = 4, numBits = 3;
    let entry = "", w, c, bits, resb, maxpower, power;
    const result = [];
    const data = { val: getNextValue(0), position: resetValue, index: 1 };

    function readBits(n) {
      bits = 0; maxpower = Math.pow(2, n); power = 1;
      while (power !== maxpower) {
        resb = data.val & data.position;
        data.position >>= 1;
        if (data.position === 0) {
          data.position = resetValue;
          data.val = getNextValue(data.index++);
        }
        bits |= (resb > 0 ? 1 : 0) * power;
        power <<= 1;
      }
      return bits;
    }

    switch (readBits(2)) {
      case 0: c = String.fromCharCode(readBits(8)); break;
      case 1: c = String.fromCharCode(readBits(16)); break;
      case 2: return "";
    }
    dictionary[3] = c;
    w = c;
    result.push(c);

    while (true) {
      if (data.index > length) return "";
      c = readBits(numBits);
      switch (c) {
        case 0:
          dictionary[dictSize++] = String.fromCharCode(readBits(8));
          c = dictSize - 1; enlargeIn--; break;
        case 1:
          dictionary[dictSize++] = String.fromCharCode(readBits(16));
          c = dictSize - 1; enlargeIn--; break;
        case 2:
          return result.join("");
      }
      if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
      if (dictionary[c]) entry = dictionary[c];
      else if (c === dictSize) entry = w + w.charAt(0);
      else return null;
      result.push(entry);
      dictionary[dictSize++] = w + entry.charAt(0);
      enlargeIn--;
      w = entry;
      if (enlargeIn === 0) { enlargeIn = Math.pow(2, numBits); numBits++; }
    }
  }

  // Dean Edwards' p.a.c.k.e.r. word encoding, base `a` (up to 62).
  function packerEncode(c, a) {
    return (c < a ? "" : packerEncode(Math.floor(c / a), a)) +
      ((c = c % a) > 35 ? String.fromCharCode(c + 29) : c.toString(36));
  }

  function unpack(p, a, c, k) {
    const dict = {};
    while (c--) dict[packerEncode(c, a)] = k[c] || packerEncode(c, a);
    return p.replace(/\b\w+\b/g, (w) => (w in dict ? dict[w] : w));
  }

  // Parse a JS single-quoted string literal starting at s[i] === "'".
  // Returns [value, indexAfterClosingQuote].
  function readQuoted(s, i) {
    let out = "";
    i++;
    while (i < s.length) {
      const ch = s[i];
      if (ch === "\\") {
        const n = s[i + 1];
        if (n === "x") { out += String.fromCharCode(parseInt(s.substr(i + 2, 2), 16)); i += 4; continue; }
        if (n === "u") { out += String.fromCharCode(parseInt(s.substr(i + 2, 4), 16)); i += 6; continue; }
        out += ({ n: "\n", r: "\r", t: "\t" })[n] ?? n;
        i += 2; continue;
      }
      if (ch === "'") return [out, i + 1];
      out += ch; i++;
    }
    throw new Error("unterminated string");
  }

  // Given the full HTML (or the text of the packed script), return chapter data.
  function decodeChapter(text) {
    const start = text.indexOf("return p;}('");
    if (start < 0) throw new Error("packed chapter script not found");
    let i = start + "return p;}(".length;

    const [p, afterP] = readQuoted(text, i);
    const m = /^\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*/.exec(text.slice(afterP, afterP + 40));
    if (!m) throw new Error("packer arguments not found");
    const a = parseInt(m[1], 10), c = parseInt(m[2], 10);
    i = afterP + m[0].length;
    const [kEncoded] = readQuoted(text, i);

    const k = lzDecompressFromBase64(kEncoded).split("|");
    const code = unpack(p, a, c, k);

    const js = /imgData\((\{[\s\S]*\})\)\.preInit\(\)/.exec(code);
    if (!js) throw new Error("imgData payload not found");
    return JSON.parse(js[1]);
  }

  root.MHGDecoder = { decodeChapter, lzDecompressFromBase64 };
  if (typeof module !== "undefined") module.exports = root.MHGDecoder;
})(typeof globalThis !== "undefined" ? globalThis : this);
