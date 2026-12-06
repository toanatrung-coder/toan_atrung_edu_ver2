// Quyền của người đang dùng. Chế độ demo: toàn quyền.
// Chỉ để ẩn/hiện nút; máy chủ mới là nơi thực sự chặn.
export const me = { admin: true, userId: null };
export const canEdit = (row) => me.admin || (row.ownerId != null && row.ownerId === me.userId);
// Thông báo chung chỉ quản trị sửa / đánh dấu.
export const canEditNotification = (n) => me.admin || n.classId !== '';
