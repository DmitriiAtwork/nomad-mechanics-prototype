"""Бизнес-правила статусов (R-STATUS, R-ORDER, D-037) — таблицы данных, проверяются только на сервере."""

# Действия назначенного исполнителя: вид услуги → действие → (из статуса, в статус)
EXEC_ACTIONS: dict[str, dict[str, tuple[str, str]]] = {
    'mobile': {'depart': ('assigned', 'on_way'), 'arrive': ('on_way', 'arrived'),
               'start': ('approved', 'in_work'), 'complete': ('in_work', 'done')},
    'workshop': {'receive': ('assigned', 'received'),
                 'start': ('approved', 'in_work'), 'complete': ('in_work', 'done')},
    'tow': {'depart': ('assigned', 'on_way'), 'load': ('on_way', 'picked_up'), 'deliver': ('picked_up', 'delivered')},
}

# Подтверждение заказчиком завершения (K13): ремонт — после «done», эвакуатор — после «delivered»
CONFIRM_FROM = {'mobile': 'done', 'workshop': 'done', 'tow': 'delivered'}

# Смета ремонта: из каких статусов исполнитель может отправить версию (у эвакуатора сметы ремонта нет)
ESTIMATE_FROM = {'mobile': ('arrived', 'estimate', 'approved'), 'workshop': ('received', 'estimate', 'approved')}

# Отмена услуги и замена исполнителя заказчиком — как в принятом прототипе (dev/sosx.js, svcCan):
# отмена — до начала работ/погрузки (включая согласованную смету), замена — до согласования сметы.
# Множества общие для всех видов: каждый вид проходит только свои статусы.
CANCEL_FROM_ALL = ('waiting', 'searching', 'offers', 'assigned', 'on_way', 'arrived', 'estimate', 'received', 'approved')
REPLACE_FROM_ALL = ('assigned', 'on_way', 'arrived', 'estimate', 'received')
CANCEL_FROM = {k: CANCEL_FROM_ALL for k in ('mobile', 'workshop', 'tow')}
REPLACE_FROM = {k: REPLACE_FROM_ALL for k in ('mobile', 'workshop', 'tow')}
# Мастерскую нельзя отменить, пока к ней едет назначенный эвакуатор (прототип: wsLocked)
TOW_LOCKS_WORKSHOP = ('assigned', 'on_way', 'picked_up')

# Статусы эвакуатора, которые означают «мотоцикл доставлен»
DELIVERED = ('delivered', 'confirmed', 'paid')

# Запрос стоимости (07) — статусы сделки типа quote
QUOTE_EXEC = {'start': ('approved', 'in_work'), 'complete': ('in_work', 'done')}
QUOTE_ESTIMATE_FROM = ('quoted', 'estimate', 'approved')
