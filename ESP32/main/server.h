#ifndef SERVER_H_
#define SERVER_H_ 1
#define SERVER_MAX_CLIENT_COUNT 8
typedef void (*receive_callback_t)(uint8_t *packet, int size);
typedef struct
{
    int clients[SERVER_MAX_CLIENT_COUNT];
    uint32_t version;
} server_task_context_t;
void init_server();
void server_send_packet(server_task_context_t *ctx, uint8_t *packet, int size);
void server_wifi_connected(void *ctx);
void server_set_data_receive(receive_callback_t callback);
void server_start(void);
void server_stop(void);
#endif