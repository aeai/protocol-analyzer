`timescale 1ns/1ps
`default_nettype none

module hamming_encoder_tb;

    // DUT ports
    logic [7:0]  data;
    logic [15:0] codeword;

    // Instantiate your encoder
    hamming_encoder dut (
        .data(data),
        .out(codeword)
    );

    // -------------------------------------------
    // Simple Hamming(16,8) decoder implementation
    // (Used only for testing)
    // Returns corrected data and error flags
    // -------------------------------------------
    task automatic decode_hamming16_8(
        input  logic [15:0] cw_in,
        output logic [7:0]  data_out,
        output logic        single_err,
        output logic        double_err
    );
        logic [15:0] cw;
        logic s1, s2, s4, s8;
        logic [3:0] syndrome;
        logic pg;

        cw = cw_in;

        // syndrome bits
        s1 = cw[0] ^ cw[2] ^ cw[4] ^ cw[6] ^ cw[8] ^ cw[10] ^ cw[12] ^ cw[14];
        s2 = cw[1] ^ cw[2] ^ cw[5] ^ cw[6] ^ cw[9] ^ cw[10] ^ cw[13] ^ cw[14];
        s4 = cw[3] ^ cw[4] ^ cw[5] ^ cw[6] ^ cw[11] ^ cw[12] ^ cw[13] ^ cw[14];
        s8 = cw[7] ^ cw[8] ^ cw[9] ^ cw[10] ^ cw[11] ^ cw[12] ^ cw[13] ^ cw[14];

        syndrome = {s8, s4, s2, s1};

        pg = ^cw;

        single_err = 0;
        double_err = 0;

        if (pg === 0 && syndrome === 0) begin
            // no error
        end
        else if (pg === 1 && syndrome != 0) begin
            // single-bit error in positions 1..15
            cw[syndrome-1] = ~cw[syndrome-1];
            single_err = 1;
        end
        else if (pg === 1 && syndrome == 0) begin
            // single-bit error in global parity bit (pos16)
            cw[15] = ~cw[15];
            single_err = 1;
        end
        else begin
            double_err = 1;
        end

        // extract corrected data
        data_out[0] = cw[2];
        data_out[1] = cw[4];
        data_out[2] = cw[5];
        data_out[3] = cw[6];
        data_out[4] = cw[8];
        data_out[5] = cw[9];
        data_out[6] = cw[10];
        data_out[7] = cw[11];
    endtask

    // *****************************************************
    // Main test process
    // *****************************************************
    initial begin
        int i, bitpos;
        logic [15:0] corrupted;
        logic [7:0]  decoded;
        logic        s_err, d_err;

        $display("\n*** Starting Hamming(16,8) Encoder Test ***\n");

        // loop over all possible data bytes
        for (i = 0; i < 256; i++) begin
            data = i;
            #1; // allow encoder to settle

            // test each possible single-bit flip
            for (bitpos = 0; bitpos < 16; bitpos++) begin
                corrupted = codeword;
                corrupted[bitpos] = ~corrupted[bitpos]; // flip bit

                decode_hamming16_8(corrupted, decoded, s_err, d_err);

                if (decoded !== data) begin
                    $error("FAIL: data=%0d codeword=%b corrupted bit %0d decoded=%0d",
                           data, codeword, bitpos, decoded);
                    $finish;
                end

                if (!s_err) begin
                    $error("FAIL: single-bit flip at pos %0d was not flagged as single_err!", bitpos);
                    $finish;
                end
            end
        end

        $display("\n*** ALL TESTS PASSED SUCCESSFULLY ***\n");
        $finish;
    end

endmodule

`default_nettype wire
