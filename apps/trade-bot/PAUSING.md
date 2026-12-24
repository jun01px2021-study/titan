# Pausing new orders

To stop taking new orders, for example because of a bug, turn `botOrders` off in
`/admin/flags` (admins). It works at once, without a restart, and stays off
until an admin turns it on again. Who switched it and when is in the staff log.

- A new order is refused (`503 BOT_ORDERS_PAUSED`). The Exchange tab and the
  Titan+ page say that trades are paused and that nobody should send items.
- An order made before the pause goes on as usual: its offer is accepted,
  checked and paid, and holds, releases, refunds and cancelling still work.
- The bot itself is not told and changes nothing. Gifts are still handled as
  before (see the [README](README.md#orders-and-donations)), only the link to give items is hidden on the site.
- Withdrawals are not touched, they have their own switch (see
  [Withdrawals](README.md#withdrawals)).

Do not use `TRADEBOT_ENABLED=false`, a paused bot or a stopped bot for this:
those stop open orders as well.
