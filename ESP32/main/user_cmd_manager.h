#ifndef USER_CMD_MANAGER_H_
#define USER_CMD_MANAGER_H_ 1

void ucmd_issue_command(uint8_t *cmd, int length);
void init_user_cmd_manager(void);
#endif