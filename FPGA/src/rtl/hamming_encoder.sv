`default_nettype none

module hamming_encoder( input wire [7:0] data,
                        output logic [15:0] out);

always_comb begin
    out = 'b0;
    out[2]  = data[0];
    out[4]  = data[1];
    out[5]  = data[2];
    out[6]  = data[3];
    out[8]  = data[4];
    out[9]  = data[5];
    out[10] = data[6];
    out[11] = data[7];
    // p1 = XOR of  positions: 3,5,7,9,11,13,15
    out[0] = ^{out[2], out[4], out[6], out[8], out[10], out[12], out[14]};
    // p2 = XOR of positions: 3,6,7,10,11,14,15
    out[1] = ^{out[2], out[5], out[6], out[9], out[10], out[13], out[14]};
    // p4 = XOR of positions: 5,6,7,12,13,14,15
    out[3] = ^{out[4], out[5], out[6], out[11], out[12], out[13], out[14]};
    // p8 = XOR of positions: 9,10,11,12,13,14,15
    out[7] = ^{out[8], out[9], out[10], out[11], out[12], out[13], out[14]};

    out[15] = ^out;
end

endmodule

`default_nettype wire