// Static module paths let Metro package namespaces for offline use; evaluation is deferred.
export const resources: Record<string, () => Promise<Record<string, string>>> =
  {
    "tr-TR:savedfilters": async () =>
      require("../../../localization/tr-TR/savedfilters.json"),
    "tr-TR:adminseo": async () =>
      require("../../../localization/tr-TR/adminseo.json"),
    "tr-TR:prooffer": async () =>
      require("../../../localization/tr-TR/prooffer.json"),
    "tr-TR:topbar": async () =>
      require("../../../localization/tr-TR/topbar.json"),
    "tr-TR:standing": async () =>
      require("../../../localization/tr-TR/standing.json"),
    "tr-TR:bulkcollection": async () =>
      require("../../../localization/tr-TR/bulkcollection.json"),
    "tr-TR:camera": async () =>
      require("../../../localization/tr-TR/camera.json"),
    "tr-TR:sessions": async () =>
      require("../../../localization/tr-TR/sessions.json"),
    "tr-TR:aifeatures": async () =>
      require("../../../localization/tr-TR/aifeatures.json"),
    "tr-TR:credits": async () =>
      require("../../../localization/tr-TR/credits.json"),
    "tr-TR:vehiclegallery": async () =>
      require("../../../localization/tr-TR/vehiclegallery.json"),
    "tr-TR:adminmissing": async () =>
      require("../../../localization/tr-TR/adminmissing.json"),
    "tr-TR:collectionlistpicker": async () =>
      require("../../../localization/tr-TR/collectionlistpicker.json"),
    "tr-TR:detail": async () =>
      require("../../../localization/tr-TR/detail.json"),
    "tr-TR:collectionseries": async () =>
      require("../../../localization/tr-TR/collectionseries.json"),
    "tr-TR:common": async () =>
      require("../../../localization/tr-TR/common.json"),
    "tr-TR:landingpage": async () =>
      require("../../../localization/tr-TR/landingpage.json"),
    "tr-TR:copies": async () =>
      require("../../../localization/tr-TR/copies.json"),
    "tr-TR:catalogchangerequest": async () =>
      require("../../../localization/tr-TR/catalogchangerequest.json"),
    "tr-TR:missingvehicle": async () =>
      require("../../../localization/tr-TR/missingvehicle.json"),
    "tr-TR:social": async () =>
      require("../../../localization/tr-TR/social.json"),
    "tr-TR:problems": async () =>
      require("../../../localization/tr-TR/problems.json"),
    "tr-TR:catalogadmin": async () =>
      require("../../../localization/tr-TR/catalogadmin.json"),
    "tr-TR:socialprofile": async () =>
      require("../../../localization/tr-TR/socialprofile.json"),
    "tr-TR:adminback": async () =>
      require("../../../localization/tr-TR/adminback.json"),
    "tr-TR:profilesettings": async () =>
      require("../../../localization/tr-TR/profilesettings.json"),
    "tr-TR:lists": async () =>
      require("../../../localization/tr-TR/lists.json"),
    "tr-TR:missing": async () =>
      require("../../../localization/tr-TR/missing.json"),
    "tr-TR:pro": async () => require("../../../localization/tr-TR/pro.json"),
    "tr-TR:accessmanagement": async () =>
      require("../../../localization/tr-TR/accessmanagement.json"),
    "tr-TR:gettingstarted": async () =>
      require("../../../localization/tr-TR/gettingstarted.json"),
    "tr-TR:access": async () =>
      require("../../../localization/tr-TR/access.json"),
    "tr-TR:requests": async () =>
      require("../../../localization/tr-TR/requests.json"),
    "tr-TR:photocontributions": async () =>
      require("../../../localization/tr-TR/photocontributions.json"),
    "tr-TR:cardedscan": async () =>
      require("../../../localization/tr-TR/cardedscan.json"),
    "tr-TR:moderation": async () =>
      require("../../../localization/tr-TR/moderation.json"),
    "tr-TR:collection": async () =>
      require("../../../localization/tr-TR/collection.json"),
    "tr-TR:verification": async () =>
      require("../../../localization/tr-TR/verification.json"),
    "tr-TR:scanguide": async () =>
      require("../../../localization/tr-TR/scanguide.json"),
    "tr-TR:catalog": async () =>
      require("../../../localization/tr-TR/catalog.json"),
    "tr-TR:settingsform": async () =>
      require("../../../localization/tr-TR/settingsform.json"),
    "tr-TR:adminplans": async () =>
      require("../../../localization/tr-TR/adminplans.json"),
    "tr-TR:photocontribution": async () =>
      require("../../../localization/tr-TR/photocontribution.json"),
    "tr-TR:scan": async () => require("../../../localization/tr-TR/scan.json"),
    "tr-TR:homespotlight": async () =>
      require("../../../localization/tr-TR/homespotlight.json"),
    "tr-TR:socialcommunity": async () =>
      require("../../../localization/tr-TR/socialcommunity.json"),
    "tr-TR:help": async () => require("../../../localization/tr-TR/help.json"),
    "tr-TR:legal": async () =>
      require("../../../localization/tr-TR/legal.json"),
    "tr-TR:stats": async () =>
      require("../../../localization/tr-TR/stats.json"),
    "tr-TR:home": async () => require("../../../localization/tr-TR/home.json"),
    "tr-TR:postcomposer": async () =>
      require("../../../localization/tr-TR/postcomposer.json"),
    "tr-TR:community": async () =>
      require("../../../localization/tr-TR/community.json"),
    "tr-TR:admincatalogchanges": async () =>
      require("../../../localization/tr-TR/admincatalogchanges.json"),
    "tr-TR:seriesdetail": async () =>
      require("../../../localization/tr-TR/seriesdetail.json"),
    "tr-TR:scans": async () =>
      require("../../../localization/tr-TR/scans.json"),
    "tr-TR:composer": async () =>
      require("../../../localization/tr-TR/composer.json"),
    "tr-TR:adminsettings": async () =>
      require("../../../localization/tr-TR/adminsettings.json"),
    "tr-TR:compare": async () =>
      require("../../../localization/tr-TR/compare.json"),
    "tr-TR:profile": async () =>
      require("../../../localization/tr-TR/profile.json"),
    "tr-TR:scanmethod": async () =>
      require("../../../localization/tr-TR/scanmethod.json"),
    "tr-TR:deleteaccount": async () =>
      require("../../../localization/tr-TR/deleteaccount.json"),
    "en-US:savedfilters": async () =>
      require("../../../localization/en-US/savedfilters.json"),
    "en-US:adminseo": async () =>
      require("../../../localization/en-US/adminseo.json"),
    "en-US:prooffer": async () =>
      require("../../../localization/en-US/prooffer.json"),
    "en-US:topbar": async () =>
      require("../../../localization/en-US/topbar.json"),
    "en-US:standing": async () =>
      require("../../../localization/en-US/standing.json"),
    "en-US:bulkcollection": async () =>
      require("../../../localization/en-US/bulkcollection.json"),
    "en-US:camera": async () =>
      require("../../../localization/en-US/camera.json"),
    "en-US:sessions": async () =>
      require("../../../localization/en-US/sessions.json"),
    "en-US:aifeatures": async () =>
      require("../../../localization/en-US/aifeatures.json"),
    "en-US:credits": async () =>
      require("../../../localization/en-US/credits.json"),
    "en-US:vehiclegallery": async () =>
      require("../../../localization/en-US/vehiclegallery.json"),
    "en-US:adminmissing": async () =>
      require("../../../localization/en-US/adminmissing.json"),
    "en-US:collectionlistpicker": async () =>
      require("../../../localization/en-US/collectionlistpicker.json"),
    "en-US:detail": async () =>
      require("../../../localization/en-US/detail.json"),
    "en-US:collectionseries": async () =>
      require("../../../localization/en-US/collectionseries.json"),
    "en-US:common": async () =>
      require("../../../localization/en-US/common.json"),
    "en-US:landingpage": async () =>
      require("../../../localization/en-US/landingpage.json"),
    "en-US:copies": async () =>
      require("../../../localization/en-US/copies.json"),
    "en-US:catalogchangerequest": async () =>
      require("../../../localization/en-US/catalogchangerequest.json"),
    "en-US:missingvehicle": async () =>
      require("../../../localization/en-US/missingvehicle.json"),
    "en-US:social": async () =>
      require("../../../localization/en-US/social.json"),
    "en-US:problems": async () =>
      require("../../../localization/en-US/problems.json"),
    "en-US:catalogadmin": async () =>
      require("../../../localization/en-US/catalogadmin.json"),
    "en-US:socialprofile": async () =>
      require("../../../localization/en-US/socialprofile.json"),
    "en-US:adminback": async () =>
      require("../../../localization/en-US/adminback.json"),
    "en-US:profilesettings": async () =>
      require("../../../localization/en-US/profilesettings.json"),
    "en-US:lists": async () =>
      require("../../../localization/en-US/lists.json"),
    "en-US:missing": async () =>
      require("../../../localization/en-US/missing.json"),
    "en-US:pro": async () => require("../../../localization/en-US/pro.json"),
    "en-US:accessmanagement": async () =>
      require("../../../localization/en-US/accessmanagement.json"),
    "en-US:gettingstarted": async () =>
      require("../../../localization/en-US/gettingstarted.json"),
    "en-US:access": async () =>
      require("../../../localization/en-US/access.json"),
    "en-US:requests": async () =>
      require("../../../localization/en-US/requests.json"),
    "en-US:photocontributions": async () =>
      require("../../../localization/en-US/photocontributions.json"),
    "en-US:cardedscan": async () =>
      require("../../../localization/en-US/cardedscan.json"),
    "en-US:moderation": async () =>
      require("../../../localization/en-US/moderation.json"),
    "en-US:collection": async () =>
      require("../../../localization/en-US/collection.json"),
    "en-US:verification": async () =>
      require("../../../localization/en-US/verification.json"),
    "en-US:scanguide": async () =>
      require("../../../localization/en-US/scanguide.json"),
    "en-US:catalog": async () =>
      require("../../../localization/en-US/catalog.json"),
    "en-US:settingsform": async () =>
      require("../../../localization/en-US/settingsform.json"),
    "en-US:adminplans": async () =>
      require("../../../localization/en-US/adminplans.json"),
    "en-US:photocontribution": async () =>
      require("../../../localization/en-US/photocontribution.json"),
    "en-US:scan": async () => require("../../../localization/en-US/scan.json"),
    "en-US:homespotlight": async () =>
      require("../../../localization/en-US/homespotlight.json"),
    "en-US:socialcommunity": async () =>
      require("../../../localization/en-US/socialcommunity.json"),
    "en-US:help": async () => require("../../../localization/en-US/help.json"),
    "en-US:legal": async () =>
      require("../../../localization/en-US/legal.json"),
    "en-US:stats": async () =>
      require("../../../localization/en-US/stats.json"),
    "en-US:home": async () => require("../../../localization/en-US/home.json"),
    "en-US:postcomposer": async () =>
      require("../../../localization/en-US/postcomposer.json"),
    "en-US:community": async () =>
      require("../../../localization/en-US/community.json"),
    "en-US:admincatalogchanges": async () =>
      require("../../../localization/en-US/admincatalogchanges.json"),
    "en-US:seriesdetail": async () =>
      require("../../../localization/en-US/seriesdetail.json"),
    "en-US:scans": async () =>
      require("../../../localization/en-US/scans.json"),
    "en-US:composer": async () =>
      require("../../../localization/en-US/composer.json"),
    "en-US:adminsettings": async () =>
      require("../../../localization/en-US/adminsettings.json"),
    "en-US:compare": async () =>
      require("../../../localization/en-US/compare.json"),
    "en-US:profile": async () =>
      require("../../../localization/en-US/profile.json"),
    "en-US:scanmethod": async () =>
      require("../../../localization/en-US/scanmethod.json"),
    "en-US:deleteaccount": async () =>
      require("../../../localization/en-US/deleteaccount.json"),
  };
