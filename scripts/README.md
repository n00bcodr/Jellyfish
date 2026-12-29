<img src="../logos/jellyfish.png" alt="jellyfish" width="15%" align="center"/> Scripts 📜
====================

These are various JavaScripts I use along with the theme for Jellyfin. These scripts provide extra functionality that cannot be achieved with CSS alone.

Here's a breakdown of what each script does:

### [title.js](title.js)

-   Changes the browser tab title from "Jellyfin" to "Jellyfish". Theoritically one can use it to change it to anything.

### [loginimage.js](loginimage.js)

-  Displays the user's profile picture on the manual login screen instead of the name. When a user is selected, their avatar appears above the password field. This script can be used without this theme and is tested on a few different themes. \
  Check [login2.png](../screenshots/login2.png)

> [!Warning]
> Only use this script if all your users are on visible on the login screen, this completely hides the username text input field, making it difficult to manual login.

### [quickconnect.js](quickconnect.js)

-  Shows the Quick Connect code large on its own line in the Quick Connect dialog. Jellyfin puts "Enter code 123456 to login" in a single piece of text, so CSS alone can only enlarge the whole sentence; this wraps the digits so [loginpage.css](../loginpage.css) can style them. Optional: without it the dialog still looks fine, just with the whole sentence enlarged.

### [pausescreen.js](pausescreen.js)

> [!IMPORTANT]
> There will be no updates to this as it will now be maintained using the [Jellyfin-Enhanced](https://github.com/n00bcodr/Jellyfin-Enhanced/) plugin

- Displays a dynamic pause screen overlay when media is paused. It shows the item's logo, details (year, rating, runtime), and a spinning disc art. This is a modified version of the script by [BobHasNoSoul](https://github.com/BobHasNoSoul/Jellyfin-PauseScreen). This also has all the CSS needed in the script itself, so it doesn't need a separate CSS file.

### [rating.js](rating.js)

- Adds the content rating (e.g., PG, R, TV-MA) as a rating attribute to the rating element in the HTML to help style it as jellyfin does not do it natively. \
  This is a companion script for the ratings.css modification. It allows for applying specific styles to different content ratings, such as adding colors.  \
  Check [ratings.png](../screenshots/ratings.png)


### [theme_selector.js](theme_selector.js)

- Adds a theme selector dropdown menu to the user's profile settings. This is to make it easier for users to switch between the different [color schemes](/colors/) available in the Jellyfish theme without manually adding @imports

<table align="center">
  <tr>
    <th style="text-align:center">Button</th>
    <th style="text-align:center">Options</th>
  </tr>
  <tr>
    <td><img src="../screenshots/theme_select_button.png" width="500"/></td>
    <td><img src="../screenshots/theme_select_options.png" width="500"/></td>
  </tr>
</table>


### [Dashboard Theming](dashboard_theming.js)

> [!WARNING]
> USE AT YOUR OWN RISK!!
>
> Jellyfin for good reason [removed the ability](https://github.com/jellyfin/jellyfin-web/issues/7220#issuecomment-3427290912) to add custom CSS in the dashboard in version 10.11.

### Pre-Requisites:

 - File Transformation Plugin - https://github.com/IAmParadox27/jellyfin-plugin-file-transformation/ (Not a must if you have the right permissions on index.html, but recommended)
 - JavaScript Injector plugin https://github.com/n00bcodr/Jellyfin-JavaScript-Injector


<table align="center">
    <td><img src="../screenshots/10.11_dashboard.png" width="500"/></td>
</table>

**What the script does**
- Loads `theme.css` on the dashboard (Jellyfin blocks Custom CSS there).
- Uses the color palette the signed-in user picked with [theme_selector.js](theme_selector.js) or the Jellyfin Enhanced plugin's theme selector, including the random daily one. It is applied on top of the list below; with *Default* selected, only the list is used.
- Adds a **Refresh Theme** button to the dashboard, which re-fetches the theme without cache.
- A **Match my theme selector palette** checkbox in the same place (shown when a theme selector is found) turns that palette off or on for the dashboard (saved per browser). To change the default for everyone, set `FOLLOW_USER_PALETTE` in the script.
- Adds an editable **Dashboard Theme CSS URLs** box under *Dashboard → Branding → Custom CSS* (saved per browser). Use it to add a color palette (e.g. `.../colors/coal.css`) or `jellyfin-enhanced.css` if you use the Jellyfin Enhanced plugin. *Reset* goes back to the list in the script.
  
  > [!NOTE]
  > That list only themes the **dashboard**. To use Jellyfish on the rest of Jellyfin, the imports go in Jellyfin's own **Custom CSS code** box on the same page (see [Installation](../README.md#installation) or the [Theme Builder](https://n00bcodr.github.io/Jellyfish/)); if Jellyfish is not in there yet, the page shows an **Add basic Jellyfish theme** button that fills in the basic import for you, then press Jellyfin's Save.
- It copies class names from the dashboard's own buttons and fields instead of hard-coding Jellyfin's generated `css-…` names, so it keeps working when Jellyfin rebuilds.


🚀 Installation
---------------

If you're here, I’ll assume you're familiar with injecting custom JavaScript. 😄 \
You can also use the plugin [Jellyfin JavaScript Injector](https://github.com/n00bcodr/Jellyfin-JavaScript-Injector)
