#ifndef DVP_H_
#define DVP_H_ 1

#define DVP_FRAME_W 32         
#define DVP_FRAME_H 32         
#define DVP_BYTES_PER_PIXEL 1 // we treat it as 8-bit raw
#define DVP_FRAME_SIZE DVP_FRAME_W * DVP_FRAME_H * DVP_BYTES_PER_PIXEL
#define DVP_MSG_BUFFER_SIZE (DVP_FRAME_SIZE+4) *32 //frame_size + 4(msg buffer size overhead) * (max number of frames in the buffer)
uint32_t dvp_get_current_frame_idx(void);
void init_dvp(void);
void dvp_receive_frame(uint8_t* buffer);
#endif