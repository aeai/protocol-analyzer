#ifndef SERVER_H_
#define SERVER_H_ 1
#define SERVER_MAX_CLIENT_COUNT 4
typedef void (*receive_callback_t)(uint8_t *packet, int size);
void init_server(void);
void server_send_packet(uint8_t *packet, int size);
void server_wifi_connected(void *ctx);
void server_set_data_receive(receive_callback_t callback);
void server_start(void);
void server_stop(void);
#endif