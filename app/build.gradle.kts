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
        versionCode = 1
        versionName = "1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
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
