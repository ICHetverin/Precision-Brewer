//
//  MassControlsView.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 07/12/2026.
//

import SwiftUI

struct MassControlsView : View {
    @Binding var currentMass: Double
    let connectionState: ConnectionState
    
    private let simulatedPourMass = 10.0
    
    var body: some View {
        HStack{
            Button {
                currentMass += simulatedPourMass
                print("Current mass: \(currentMass)")
            } label: {
                Text("+\(simulatedPourMass.formatted(.number)) g")
                    .frame(width: 60, height: 50)
            }
            .buttonStyle(.borderedProminent)
            .buttonBorderShape(.roundedRectangle)
            .disabled(!connectionState.isConnected)
            
            Button {
                currentMass = 0
                print("Tared")
            } label: {
                Text("Tare")
                    .frame(width: 60, height: 50)
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.roundedRectangle)
            .disabled(!connectionState.isConnected)
        }
    }
}
