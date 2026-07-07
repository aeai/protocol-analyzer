import { AnalyzerPacket, ProtocolType } from "../../sdk";
import {
  byteArrayTerm,
  globTerm,
  numberArrayTerm,
  numericTerm,
  StringToken,
  TermFactory,
  ValueExpression,
} from "../../sdk/filter/FilterModel";

export const RawTermFactory: TermFactory<AnalyzerPacket> = {
  createTerm: function (
    category: StringToken,
    parameter: ValueExpression,
  ): (T: AnalyzerPacket) => boolean {
    switch (category.value) {
      case "idx":
        return numericTerm<AnalyzerPacket>(parameter, (itm) => itm.idx);
      case "time":
        return numericTerm<AnalyzerPacket>(parameter, (itm) => itm.time, -9);
      case "channel":
        return numericTerm<AnalyzerPacket>(parameter, (itm) => itm.channel);
      case "indexList":
        return numberArrayTerm<AnalyzerPacket>(parameter, (itm) => itm.indexList);
      case "protocol":
        return globTerm<AnalyzerPacket>(
          parameter,
          (itm) => ProtocolType[itm.protocol] ?? "",
          { caseInsensitive: true },
        );
      case "payload":
        return byteArrayTerm<AnalyzerPacket>(
          parameter,
          (itm, i) => itm.payload[i],
          (itm) => itm.payload.length,
        );
      default:
        return (): boolean => false;
    }
  },
};
