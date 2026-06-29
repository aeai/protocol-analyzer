import { AnalyzerPacket, ProtocolType } from "../../sdk";
import {
  compare,
  StringToken,
  TermFactory,
  ValueExpression,
  ValueLiteralAddressEverything,
} from "../../sdk/filter/FilterModel";

export const RawTermFactory: TermFactory<AnalyzerPacket> = {
  createTerm: function (
    category: StringToken,
    parameter: ValueExpression,
  ): (T: AnalyzerPacket) => boolean {
    switch (category.value) {
      case "channel":
        if (parameter.type === "number") {
          const v = parameter.value;
          const cmp = parameter.comparison;
          return (itm: AnalyzerPacket): boolean =>
            compare(itm.channel, cmp, v);
        }
        break;
      case "idx":
        if (parameter.type === "number") {
          const v = BigInt(parameter.value);
          const cmp = parameter.comparison;
          return (itm: AnalyzerPacket): boolean => compare(itm.idx, cmp, v);
        }
        break;
      case "time":
        if (parameter.type === "number") {
          const v = BigInt(parameter.value);
          const cmp = parameter.comparison;
          return (itm: AnalyzerPacket): boolean => compare(itm.time, cmp, v);
        }
        break;
      case "protocol":
        if (parameter.type === "string") {
          const pt = parameter.value;
          return (itm: AnalyzerPacket): boolean => {
            const str = ProtocolType[itm.protocol];
            return str === pt;
          };
        }
        break;
      case "payload":
        if (parameter.type === "number") {
          const pt = parameter.value;
          const cmp = parameter.comparison;
          const addr = parameter.address;
          if (addr === ValueLiteralAddressEverything) {
            return (itm: AnalyzerPacket): boolean =>
              compare(itm.payload[0], cmp, pt);
          } else if (addr.address.length == 1) {
            const idx = addr.address[0];
            if (idx < 4) {
              return (itm: AnalyzerPacket): boolean =>
                compare(itm.payload[idx], cmp, pt);
            }
          } else if (addr.address.length >= 2) {
            const idxStart = addr.address[0];
            const idxEnd = addr.address[1];
            if (idxStart >= 0 && idxEnd < 4 && idxStart <= idxEnd) {
              const byteCount = idxEnd - idxStart + 1;
              if (pt < 0 || pt >= Math.pow(2, 8 * byteCount)) {
                return (itm: AnalyzerPacket): boolean => false;
              }
              return (itm: AnalyzerPacket): boolean => {
                let actual = 0;
                for (let index = idxStart; index <= idxEnd; index++) {
                  actual = actual * 256 + itm.payload[index];
                }
                return compare(actual, cmp, pt);
              };
            }
          }
        } else if (parameter.type === "bitPattern") {
          const pt = parameter.pattern;
          const addr = parameter.address;
          if (addr === ValueLiteralAddressEverything) {
            return (itm: AnalyzerPacket): boolean => {
              return (itm.payload[0] & pt.masks[0]) === pt.values[0];
            };
          } else if (addr.address.length == 1) {
            const idx = addr.address[0];
            if (idx < 4) {
              return (itm: AnalyzerPacket): boolean => {
                return (itm.payload[idx] & pt.masks[0]) === pt.values[0];
              };
            }
          } else {
            const idxStart = addr.address[0];
            const idxEnd = addr.address[1];

            if (idxStart >= 0 && idxEnd < 4 && idxStart <= idxEnd) {
              if (pt.values.length < idxEnd - idxStart + 1) {
                return (itm): boolean => false;
              }
              return (itm: AnalyzerPacket): boolean => {
                let res = true;
                let pidx = 0;
                for (let index = idxStart; index <= idxEnd; index++) {
                  res =
                    res &&
                    (itm.payload[index] & pt.masks[pidx]) === pt.values[pidx];
                  pidx++;
                  if (!res) {
                    return false;
                  }
                }
                return res;
              };
            }
          }
        }
        break;
      default:
        return (itm): boolean => false;
    }

    return (itm: AnalyzerPacket): boolean => false;
  },
};
