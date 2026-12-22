# Several branches

Built in December 2026. One login, up to 5 restaurants.

## What it does

| Where | What the owner gets |
| --- | --- |
| **Settings, Branches** | Add a branch: name, address, and whether to share the menu, copy it or start empty. GST number, UPI, logo, colours and languages are copied too |
| **Settings, Share one menu** | Lets an existing branch follow another one's menu, and says first what will change |
| **Top of every page** | The branch that is open, and a list to switch. Hidden for owners with one restaurant |
| **Dashboard and Reports** | Every branch side by side: sales, bills, average, unpaid, Zomato and Swiggy. One Excel file with all bills and the branch's name |

Each branch has its own tables, staff, stock, customers, printer slips, QR code and guest link. Staff belong to one branch and can't see another.

## How it works

- A new branch starts as a draft without tables, phone, map pin or Google review link: those belong to a place.
- It has the same approval as the branch it was copied from, so an approved owner can put it live right away.
- **Bill numbers never repeat.** The first branch keeps `INV-2627-0001`, the second gets `B2-2627-0001`. Branches in one state usually share a GSTIN, and GST wants each number only once a year. Devices that bill without internet are numbered across all branches too.
- Each browser tab remembers its own branch. Switching in one tab doesn't move another.
- Orders and bills saved without internet go to the branch they were made at, even if another one is open by then.

## One menu for several branches

| Changed at the main branch, for all | Set at each branch |
| --- | --- |
| Dish names, photos, descriptions, badges, veg marks, videos | Prices, also per size and add-on |
| Sizes and add-ons | Sold out |
| Sections and their order | Whether a section shows |
| Translations | Whether it sells a dish at all ("Don't sell here") |
| New and deleted dishes | Extra dishes only this branch has |

- **Own prices stay.** A branch follows the main price until it sets its own. Later changes at the main branch don't touch that one. "Use the main menu's prices" goes back.
- **Joining later:** dishes with the same name become one and keep their stock recipes. The branch's other dishes stay as its own.
- **Stopping:** the branch keeps its menu as it is and can change everything again.
- The database carries each change over by itself, so it also works for menus changed by staff, by a scan or by the admin team.

## Limits

- **An own price set equal to the main price counts as following it.** If the main price moves later, this one moves too.
- One main menu per group: a branch that follows can't be followed.
- Dishes are matched by name when joining. "Paneer Tikka" and "Tikka Paneer" stay two dishes.
- A manager at the main branch who may edit the menu changes it for every branch that follows.
- Each branch turns on its own guest languages.
- No moving stock between branches, no shared customer list, and a loyalty card counts at one branch only.
- Staff who work at two branches need a login at each.
- A branch can't be deleted, because its bills must be kept. Set it to draft to hide it.
- A branch in another state needs its own GSTIN. The screen says so but can't check it.
- **Price:** plans are per account, so today five branches cost the same as one. Whether to charge per branch is still open.
- Not tried by a real owner with several branches.
