//
//  ContentView.swift
//  PrecisionBrewer
//
//  Created by Роман Максимов on 06/12/2026.
//

import SwiftUI

struct ContentView: View {
    @State private var connectionState: ConnectionState = .disconnected
    
    private var targetMass: Double {
        recipe.waterMass
    }
    @State private var currentMass = 0.0
    
    var recipe = Recipe(id: .init(), name: "V60", coffeeMass: 15, waterMass: 250, steps: [
        RecipeStep(title: "Предсмачивание", type: .pour(40), targetMass: 40, durationSeconds: nil),
        RecipeStep(title: "Пауза", type: .wait(45), targetMass: nil, durationSeconds: 45),
        RecipeStep(title: "Второй пролив", type: .pour(150), targetMass: 150, durationSeconds: nil),
        RecipeStep(title: "Пауза", type: .wait(30), targetMass: nil, durationSeconds: 30),
        RecipeStep(title: "Третий пролив", type: .pour(250), targetMass: 250, durationSeconds: nil),
        RecipeStep(title: "Завершение", type: .manual, targetMass: nil, durationSeconds: nil)
    ])
    
    var body: some View {
        VStack(spacing: 12){
            Text("Precision Brewer")
                .font(.title)
                .bold()
            
            Text("Smart Coffee Scale")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .padding(.bottom, 25)
            
            
            ConnectionStatusView(connectionState: connectionState)
                .padding(.bottom, 20)
            
            
            Text("\(currentMass.formatted(.number.precision(.fractionLength(1)))) g")
                .font(.system(size: 80))
                .monospacedDigit()
                .bold()
            
            
            Text("00:00")
                .font(.system(size: 40))
                .padding(.bottom, 10)
            
            
            Text("Target: \(targetMass.formatted(.number.precision(.fractionLength(1)))) g")
            
            ProgressView(value: currentMass, total: targetMass)
                .padding(.horizontal, 60)
                .padding(.bottom, 20)
            
            
            MassControlsView(currentMass: $currentMass, connectionState: connectionState)
                .padding(.bottom, 50)
            
            
            Button(){
                connectionState = connectionState.isConnected ? .disconnected : .connected
                print(connectionState.title)
            } label: {
                Text(connectionState.isConnected ? "Disconnect" : "Connect")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .padding(.horizontal, 64)
        }
    }
}

#Preview {
    ContentView()
}
