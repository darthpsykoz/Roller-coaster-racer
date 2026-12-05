plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.rollercoasterracer.game"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.rollercoasterracer.game"
        minSdk = 26          // Android 8.0 and newer
        targetSdk = 36       // required for new apps on Google Play since 31 Aug 2026
        // Google Play needs a higher versionCode for every upload: the GitHub build passes
        // its run number (VERSION_CODE); local builds use 1
        versionCode = (System.getenv("VERSION_CODE") ?: "1").toInt()
        versionName = "1.0." + (System.getenv("VERSION_CODE") ?: "0")
    }

    // Release signing with the Google Play upload key. The GitHub build gets the key from
    // the repository secrets (see README); without them the release build stays unsigned.
    signingConfigs {
        // A fixed debug key (committed; debug keys aren't secret): GitHub makes a new one on every
        // machine, so each test APK had a different signature, couldn't install over the last one,
        // and uninstalling it wiped every save. With this key, new builds update in place.
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        create("upload") {
            val store = System.getenv("UPLOAD_STORE_FILE")
            if (store != null) {
                // the key file is PKCS12, where the key's password is always the store password
                // (trimmed: a space copied along with a secret is an easy mistake)
                val pw = System.getenv("UPLOAD_STORE_PASSWORD")?.trim()
                storeFile = file(store)
                storePassword = pw
                keyAlias = System.getenv("UPLOAD_KEY_ALIAS")?.trim()
                keyPassword = pw
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (System.getenv("UPLOAD_STORE_FILE") != null) signingConfig = signingConfigs.getByName("upload")
        }
    }
    buildFeatures {
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    // index.html is ~670 KB; keep it uncompressed so the WebView can stream it directly
    androidResources {
        noCompress += "html"
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.14.0")
}
