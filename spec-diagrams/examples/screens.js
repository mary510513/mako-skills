// 範例：兩個管理頁與一個對話框。裝置是 SIZE 的鍵：pc、tablet、phone。
const APP = {
  name: '範例系統', org: '〈公司名稱〉', user: '王小明',
  nav: [['訂單', [['訂單清單', 'orders'], ['出貨', 'ship']]], ['設定', [['帳號', 'users']]]],
  account: [['登出', 'orders']],
  top: [['通知', 'orders']],
};
H('訂單');
S('orders', '訂單清單', 'pc', A('orders', '訂單', B('新增訂單', 'order-new', 'p'),
  filter('單號、客戶', ['狀態', '全部']) +
  T(['單號', '客戶', '>數量', '狀態'], [
    ['<b>SO-001</b>', '甲公司', '120', chip('處理中', 'w'), { go: 'order-new' }],
    ['<b>SO-002</b>', '乙公司', '30', chip('已出貨', 'g')],
  ])), ['點一列進訂單。']);
S('order-new', '新增訂單', 'pc', A('orders', '訂單', '', '<div class="panel">' + F('客戶*', '選擇客戶', 'sel') + F('數量*', '', 'ph') + C('急件', false, '會排在最前面') + '</div>',
  { foot: B('取消', 'orders') + B('儲存', 'saved', 'p') }), [], true);
S('saved', '儲存後', 'pc', A('orders', '訂單', '', '', { dlg: D('已儲存', '<p>訂單 SO-003 已建立。</p>', B('回清單', 'orders', 'p')) }), [], true);
