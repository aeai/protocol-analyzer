import {
  byteArrayTerm,
  globTerm,
  numberArrayTerm,
  numericTerm,
  StringToken,
  TermFactory,
  ValueExpression,
} from "../../../sdk/filter";
import { I2cMessagePacket } from "./I2cInterperter";

export const I2cTermFactory: TermFactory<I2cMessagePacket> = {
  createTerm: function (
    category: StringToken,
    parameter: ValueExpression,
  ): (T: I2cMessagePacket) => boolean {
    switch (category.value) {
      case "idx":
        return numericTerm<I2cMessagePacket>(parameter, (itm) => itm.idx);
      case "time":
        return numericTerm<I2cMessagePacket>(parameter, (itm) => itm.time, -9);
      case "address":
        return numericTerm<I2cMessagePacket>(parameter, (itm) => itm.address);
      case "indexList":
        return numberArrayTerm<I2cMessagePacket>(
          parameter,
          (itm) => itm.indexList,
        );
      case "direction":
        return globTerm<I2cMessagePacket>(
          parameter,
          (itm) => (itm.read ? "read" : "write"),
          { caseInsensitive: true },
        );
      case "status":
        return globTerm<I2cMessagePacket>(parameter, (itm) => itm.status, {
          caseInsensitive: true,
        });
      case "addressAck":
        return globTerm<I2cMessagePacket>(
          parameter,
          (itm) => itm.addressAckState,
          { caseInsensitive: true },
        );
      case "marginal":
        return globTerm<I2cMessagePacket>(
          parameter,
          (itm) => (itm.marginal ? "true" : "false"),
          { caseInsensitive: true },
        );
      case "flags":
        return byteArrayTerm<I2cMessagePacket>(
          parameter,
          (itm, i) => (i === 0 ? itm.flags : undefined),
          () => 1,
        );
      case "payload":
        return byteArrayTerm<I2cMessagePacket>(
          parameter,
          (itm, i) => itm.payload[i]?.data,
          (itm) => itm.payload.length,
        );
      default:
        return (): boolean => false;
    }
  },
};
