# Put the newest Vintinuum extension (3.17.3) in Chrome

You do not need this for the new player: the version before this one already opens it. 3.17.3 always uses the vintinuum.com player for links and files, and sends only torrents to the desktop app.

1. Open the Ubuntu (WSL) terminal and paste:
   `cd ~/vintinuum-extension && git pull --ff-only && rsync -a --exclude=".git" ~/vintinuum-extension/ /mnt/c/vintinuum-extension/`
2. In Chrome's address bar, type `chrome://extensions` and press Enter.
3. On the **Vintinuum** card, click the round arrow (↺).
4. The card should now show **3.17.3**.
5. Right-click any video link and choose **▶ Play in DirRM Player**. A window opens on vintinuum.com and plays it.

If step 1 stops with "Not possible to fast-forward", a file in that folder was changed by hand. Nothing is lost; put a note on the card.

Checked 2027-01-02: that folder is clean on branch `confluence/dirrm-newest`, and GitHub's copy is exactly four commits ahead. Not checked: `C:\vintinuum-extension` itself, which the council's sandbox cannot see.
