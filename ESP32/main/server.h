#ifndef SERVER_H_
#define SERVER_H_ 1
void init_server();
void srv_send_packet(uint8_t *packet, int size);
void server_wifi_connected(void *ctx);
void server_start(void);
void server_stop(void);
#endif