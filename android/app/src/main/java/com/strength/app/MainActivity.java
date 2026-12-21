package com.strength.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BackupDocuments.class);
        registerPlugin(TrainingTools.class);
        registerPlugin(StrengthHealth.class);
        super.onCreate(savedInstanceState);
    }
}
